import { beforeEach, describe, expect, it, vi } from "vitest";

const owner = vi.hoisted(() => ({ current: null as unknown }));
const sessions = vi.hoisted(() => new Map<string, unknown>());
vi.mock("../../../bridge/commands", () => ({ TerminalControlOwner: async () => owner.current }));
vi.mock("../../mirror", () => ({ REALM: { kind: "window", id: "main", label: "Main" } }));
vi.mock("../InteractivePane", () => ({ interactiveSessions: sessions }));

import { unfoldDialog } from "./unfoldDialog";

const term = { cols: 80, rows: 45 };
const resizeCovered = vi.fn((size: { cols: number; rows: number }) => Object.assign(term, size));

describe("a dialog folded in a terminal no one sees", () => {
  beforeEach(() => {
    owner.current = null;
    Object.assign(term, { cols: 80, rows: 45 });
    resizeCovered.mockClear();
    sessions.set("t1", { term, presenting: false, sessionDead: false, resizeCovered });
  });

  it("gets the rows it lacks, once however many cards ask", async () => {
    expect(await Promise.all([unfoldDialog("t1", 6), unfoldDialog("t1", 6)])).toEqual([true, true]);
    expect(resizeCovered.mock.calls).toEqual([[{ cols: 80, rows: 52 }]]);
  });

  it("stays as it is where someone sees the terminal", async () => {
    owner.current = { kind: "phone", id: "p1", label: "iPhone" };
    expect(await unfoldDialog("t1", 6)).toBe(false);
    owner.current = null;
    sessions.set("t1", { term, presenting: true, sessionDead: false, resizeCovered });
    await unfoldDialog("t1", 6);
    expect(resizeCovered).not.toHaveBeenCalled();
  });
});
