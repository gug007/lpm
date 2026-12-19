import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  showTerminal: vi.fn(() => Promise.resolve(false)),
  unlisten: vi.fn(),
  attached: [] as Array<(off: () => void) => void>,
}));

vi.mock("../../../bridge/commands", () => ({ ShowTerminal: mocks.showTerminal }));
vi.mock("../../../bridge/runtime", () => ({
  EventsOnReady: () => new Promise((resolve) => mocks.attached.push(resolve)),
}));

import { replayKeptTerminal } from "./keptReplay";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const attach = async () => {
  mocks.attached.shift()?.(mocks.unlisten);
  await settle();
};

beforeEach(() => {
  mocks.showTerminal.mockClear();
  mocks.unlisten.mockClear();
  mocks.attached.length = 0;
});

describe("replayKeptTerminal", () => {
  // Asking also starts the terminal's flow count over, so one asked for before
  // the pane hears it would still owe acks for output that reached nobody.
  it("asks for the terminal only once the pane hears it", async () => {
    replayKeptTerminal("web-1", () => {});
    await settle();
    expect(mocks.showTerminal).not.toHaveBeenCalled();
    await attach();
    expect(mocks.showTerminal).toHaveBeenCalledExactlyOnceWith("web-1");
  });

  it("asks for nothing when the pane went first", async () => {
    const stop = replayKeptTerminal("web-1", () => {});
    stop();
    await attach();
    expect(mocks.showTerminal).not.toHaveBeenCalled();
    expect(mocks.unlisten).toHaveBeenCalledTimes(1);
  });
});
