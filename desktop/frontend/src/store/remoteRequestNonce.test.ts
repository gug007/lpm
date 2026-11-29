import { describe, expect, it, vi } from "vitest";

// vi.mock hoists above any const, so the factories are inlined. `then` must
// stay undefined: a function there makes the mocked module thenable and
// vitest awaits it forever.
vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn()),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn()),
  }));

import { useAppStore } from "./app";

// The phone-relay consumer latches the consumed nonces in a ref that lives as
// long as the mounted ProjectDetail, and clears each request it consumes.
// Nonces must therefore be unique across trigger→clear cycles — a nonce
// derived from the (just-cleared) list restarts at 1 and every request after
// the first is silently dropped.
describe("remote request nonces", () => {
  it("stay unique across trigger/clear cycles", () => {
    const seen: number[] = [];
    const s = useAppStore.getState();

    s.triggerRemoteAction("proj", null);
    seen.push(useAppStore.getState().pendingRemoteActions.at(-1)!.nonce);
    s.clearPendingRemoteActions(seen.slice(-1));

    s.triggerRemoteAction("proj", null);
    seen.push(useAppStore.getState().pendingRemoteActions.at(-1)!.nonce);
    s.clearPendingRemoteActions(seen.slice(-1));

    s.triggerRemoteTerminalOp("proj", "close", "t1", "", []);
    seen.push(useAppStore.getState().pendingRemoteTerminalOp!.nonce);
    s.clearPendingRemoteTerminalOp();

    s.triggerRemoteTerminalOp("proj", "close", "t2", "", []);
    seen.push(useAppStore.getState().pendingRemoteTerminalOp!.nonce);

    expect(new Set(seen).size).toBe(seen.length);
  });
});
