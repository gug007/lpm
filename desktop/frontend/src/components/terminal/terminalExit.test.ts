import { beforeEach, describe, expect, it, vi } from "vitest";

type Ending = { code: number; output: string } | null;

const mocks = vi.hoisted(() => ({
  terminalEnding: vi.fn(),
  unlisten: vi.fn(),
  exit: (_code: number) => {},
  attach: () => {},
}));

vi.mock("../../../bridge/commands", () => ({ TerminalEnding: mocks.terminalEnding }));
vi.mock("../../../bridge/runtime", () => ({
  EventsOnReady: (_event: string, heard: (code: number) => void) => {
    mocks.exit = heard;
    return new Promise((resolve) => {
      mocks.attach = () => resolve(mocks.unlisten);
    });
  },
}));

import { onTerminalExit } from "./terminalExit";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const ended = (ending: Ending) => mocks.terminalEnding.mockResolvedValue(ending);

beforeEach(() => {
  vi.clearAllMocks();
  ended(null);
});

describe("onTerminalExit", () => {
  it("tells of an exit as it happens", async () => {
    const onExit = vi.fn();
    onTerminalExit("web-1", onExit);
    mocks.attach();
    await settle();
    expect(onExit).not.toHaveBeenCalled();
    mocks.exit(1);
    expect(onExit).toHaveBeenCalledExactlyOnceWith(1, undefined);
  });

  it("tells of one that came before it listened, with what was written", async () => {
    ended({ code: 255, output: "ssh: Could not resolve hostname box\r\n" });
    const onExit = vi.fn();
    onTerminalExit("web-1", onExit);
    mocks.attach();
    await settle();
    expect(onExit).toHaveBeenCalledExactlyOnceWith(255, "ssh: Could not resolve hostname box\r\n");
  });

  it("tells of one only once, whichever way it hears of it first", async () => {
    ended({ code: 255, output: "" });
    const heardFirst = vi.fn();
    onTerminalExit("web-1", heardFirst);
    mocks.attach();
    mocks.exit(255);
    await settle();
    expect(heardFirst).toHaveBeenCalledExactlyOnceWith(255, undefined);

    const askedFirst = vi.fn();
    onTerminalExit("web-1", askedFirst);
    mocks.attach();
    await settle();
    mocks.exit(255);
    expect(askedFirst).toHaveBeenCalledExactlyOnceWith(255, "");
  });

  it("says nothing once stopped", async () => {
    ended({ code: 255, output: "" });
    const onExit = vi.fn();
    onTerminalExit("web-1", onExit)();
    mocks.attach();
    await settle();
    expect(onExit).not.toHaveBeenCalled();
    expect(mocks.terminalEnding).not.toHaveBeenCalled();
    expect(mocks.unlisten).toHaveBeenCalledTimes(1);
  });
});
