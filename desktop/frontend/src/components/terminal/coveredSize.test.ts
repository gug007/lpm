import { beforeEach, describe, expect, it, vi } from "vitest";

const owner = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("../../../bridge/commands", () => ({ TerminalControlOwner: async () => owner.current }));
vi.mock("../../mirror", () => ({ REALM: { kind: "window", id: "main", label: "Main" } }));

import { coveredSize, shownElsewhere } from "./coveredSize";

describe("a terminal under its chat", () => {
  beforeEach(() => {
    owner.current = null;
  });

  it("grows to where a longer question fits, and keeps what is big enough", () => {
    expect(coveredSize({ cols: 80, rows: 24 })).toEqual({ cols: 80, rows: 45 });
    expect(coveredSize({ cols: 46, rows: 60 })).toEqual({ cols: 80, rows: 60 });
    expect(coveredSize({ cols: 132, rows: 30 })).toEqual({ cols: 132, rows: 45 });
    expect(coveredSize({ cols: 132, rows: 50 })).toBeNull();
  });

  it("grows by what a dialog's top is folded away for, up to a limit", () => {
    expect(coveredSize({ cols: 80, rows: 45 }, 6)).toEqual({ cols: 80, rows: 52 });
    expect(coveredSize({ cols: 132, rows: 50 }, 40)).toEqual({ cols: 132, rows: 91 });
    expect(coveredSize({ cols: 80, rows: 290 }, 400)).toEqual({ cols: 80, rows: 300 });
    expect(coveredSize({ cols: 80, rows: 300 }, 400)).toBeNull();
  });

  it("is left to whatever else shows it", async () => {
    expect(await shownElsewhere("t1")).toBe(false);
    owner.current = { kind: "window", id: "main", label: "Main" };
    expect(await shownElsewhere("t1")).toBe(false);
    owner.current = { kind: "phone", id: "p1", label: "iPhone" };
    expect(await shownElsewhere("t1")).toBe(true);
  });
});
