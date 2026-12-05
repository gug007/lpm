import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Terminal } from "@xterm/xterm";

const listeners = new Map<string, (size: { cols: number; rows: number }) => void>();
const off = vi.fn();
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: vi.fn((name: string, cb: (size: { cols: number; rows: number }) => void) => {
    listeners.set(name, cb);
    return off;
  }),
}));

import { followPtySize } from "./followPtySize";

function fakeTerm(cols = 80, rows = 24) {
  const term = { cols, rows, resize: vi.fn((c: number, r: number) => Object.assign(term, { cols: c, rows: r })) };
  return term;
}

describe("followPtySize", () => {
  beforeEach(() => {
    listeners.clear();
    off.mockClear();
  });

  it("takes the size the phone gives the PTY while this pane isn't sizing it", () => {
    const term = fakeTerm();
    followPtySize(term as unknown as Terminal, "p-1", () => false);
    listeners.get("pty-size-p-1")!({ cols: 50, rows: 40 });
    expect(term.resize).toHaveBeenCalledWith(50, 40);
  });

  it("leaves a pane that sizes the PTY itself alone", () => {
    const term = fakeTerm();
    followPtySize(term as unknown as Terminal, "p-1", () => true);
    listeners.get("pty-size-p-1")!({ cols: 50, rows: 40 });
    expect(term.resize).not.toHaveBeenCalled();
  });

  it("skips a size it already has and an empty one", () => {
    const term = fakeTerm(50, 40);
    followPtySize(term as unknown as Terminal, "p-1", () => false);
    listeners.get("pty-size-p-1")!({ cols: 50, rows: 40 });
    listeners.get("pty-size-p-1")!({ cols: 0, rows: 40 });
    expect(term.resize).not.toHaveBeenCalled();
  });

  it("stops listening when disposed", () => {
    followPtySize(fakeTerm() as unknown as Terminal, "p-1", () => false)();
    expect(off).toHaveBeenCalled();
  });
});
