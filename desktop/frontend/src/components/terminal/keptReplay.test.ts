import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  showTerminal: vi.fn(() => Promise.resolve(true)),
  unlisten: vi.fn(),
  attached: [] as Array<(off: () => void) => void>,
  heard: new Map<string, (data: string) => void>(),
}));

vi.mock("../../../bridge/commands", () => ({ ShowTerminal: mocks.showTerminal }));
vi.mock("../../../bridge/runtime", () => ({
  EventsOnReady: (event: string, cb: (data: string) => void) => {
    mocks.heard.set(event, cb);
    return new Promise((resolve) => mocks.attached.push(resolve));
  },
}));

import { hearTerminal } from "./keptReplay";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const attach = async () => {
  mocks.attached.splice(0).forEach((resolve) => resolve(mocks.unlisten));
  await settle();
};
const send = (event: string, data: string) => mocks.heard.get(`${event}-web-1`)?.(data);

function pane() {
  const written: string[] = [];
  const replayed: string[] = [];
  const hearing = hearTerminal("web-1", (data, replay) => {
    written.push(data);
    if (replay) replayed.push(data);
  });
  return { written, replayed, hearing };
}

beforeEach(() => {
  mocks.showTerminal.mockClear();
  mocks.unlisten.mockClear();
  mocks.attached.length = 0;
  mocks.heard.clear();
});

describe("hearTerminal", () => {
  // Asking also starts the terminal's flow count over, so one asked for before
  // the pane hears it would still owe acks for output that reached nobody.
  it("asks for the terminal only once the pane hears it", async () => {
    pane();
    await settle();
    expect(mocks.showTerminal).not.toHaveBeenCalled();
    await attach();
    expect(mocks.showTerminal).toHaveBeenCalledExactlyOnceWith("web-1");
  });

  it("asks for nothing when the pane went first", async () => {
    pane().hearing.stop();
    await attach();
    expect(mocks.showTerminal).not.toHaveBeenCalled();
    expect(mocks.unlisten).toHaveBeenCalledTimes(3);
  });

  it("writes a new terminal's first output once, what the pane heard of it included", async () => {
    const { written } = pane();
    send("pty-output", "password: ");
    await attach();
    expect(written).toEqual([]);
    send("pty-opening", "dev@box's password: ");
    send("pty-output", "\r\n$ ");
    expect(written).toEqual(["dev@box's password: ", "\r\n$ "]);
  });

  it("writes what it heard when an earlier pane had the start", async () => {
    const { written } = pane();
    send("pty-output", "$ ls\r\n");
    await attach();
    send("pty-opening", "");
    expect(written).toEqual(["$ ls\r\n"]);
  });

  it("goes live after the replay of a terminal the host kept", async () => {
    const { written, replayed } = pane();
    await attach();
    send("pty-replay", "$ npm start");
    send("pty-output", "\r\nready");
    expect(written).toEqual(["$ npm start", "\r\nready"]);
    expect(replayed).toEqual(["$ npm start"]);
  });

  it("keeps what it heard apart, as a connected computer's replay is told by its start", async () => {
    mocks.showTerminal.mockResolvedValueOnce(false);
    const { written, replayed } = pane();
    send("pty-output", "replay");
    send("pty-output", "live");
    await attach();
    expect(written).toEqual(["replay", "live"]);
    expect(replayed).toEqual([]);
  });

  it("keeps a replay apart from what the terminal writes now", async () => {
    const written: string[] = [];
    hearTerminal("web-1", (data, replayed) => written.push(replayed ? `again: ${data}` : data));
    send("pty-output", "$ ");
    await attach();
    send("pty-replay", "$ npm start");
    send("pty-output", "\r\nready");
    expect(written).toEqual(["$ ", "again: $ npm start", "\r\nready"]);
  });

  it("waits for nothing when lpm has nothing to send", async () => {
    mocks.showTerminal.mockResolvedValueOnce(false);
    const { written } = pane();
    send("pty-output", "$ ");
    await attach();
    expect(written).toEqual(["$ "]);
  });

  it("writes what still waits when the terminal ends first", async () => {
    const { written, hearing } = pane();
    send("pty-output", "no such file\r\n");
    hearing.release();
    hearing.release();
    expect(written).toEqual(["no such file\r\n"]);
  });
});
