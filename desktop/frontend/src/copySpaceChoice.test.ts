import { describe, expect, it } from "vitest";
import { copyInUse, copySpaceChoice } from "./copySpaceChoice";
import type { CopySpaceInfo } from "./diskSpace";
import type { ProjectInfo } from "./types";

const MB = 1024 * 1024;
const copy = (name: string, more: Partial<ProjectInfo> = {}) => ({ name, parentName: "app", ...more }) as ProjectInfo;
const space = (mb: number, more: Partial<CopySpaceInfo> = {}): CopySpaceInfo => ({
  bytes: (mb + 100) * MB,
  freeable: mb > 0 ? [{ path: "node_modules", bytes: mb * MB }] : [],
  running: false,
  ...more,
});
const working = { statusEntries: [{ key: "claude", value: "Running" }] } as Partial<ProjectInfo>;
const copies = [copy("a"), copy("b"), copy("c")];
const all = new Set(["a", "b", "c"]);
const label = (list: ProjectInfo[], spaces: [string, CopySpaceInfo | null][], ticked: ReadonlySet<string>) =>
  copySpaceChoice(list, new Map(spaces), ticked).label;

describe("copyInUse", () => {
  it("is a copy that's running, has an agent at work, or is used by something else", () => {
    expect(copyInUse(copy("a"))).toBeNull();
    expect(copyInUse(copy("a", { running: true }))).toBe("running");
    expect(copyInUse(copy("a"), space(1, { running: true }))).toBe("running");
    expect(copyInUse(copy("a", working))).toBe("agent");
    expect(copyInUse(copy("a"), space(1, { inUse: null }))).toBeNull();
    expect(copyInUse(copy("a"), space(1, { inUse: "node is running." }))).toBe("inUse");
  });
});

describe("the Free space button", () => {
  it("counts down the copies still being measured", () => {
    expect(label(copies, [], all)).toBe("Measuring 3 copies…");
    expect(label(copies, [["a", space(5)], ["b", null]], all)).toBe("Measuring 1 copy…");
  });

  it("says there's nothing to free only once every copy was measured", () => {
    expect(label(copies, [["a", space(0)], ["b", space(0)]], all)).toBe("Measuring 1 copy…");
    expect(label(copies, [["a", space(0)], ["b", space(0)], ["c", null]], all)).toBe("Nothing to free");
  });

  it("counts what is ticked", () => {
    const spaces: [string, CopySpaceInfo][] = [["a", space(700)], ["b", space(300)], ["c", space(0)]];
    expect(label(copies, spaces, all)).toBe("Free 1000 MB in 2 copies");
    expect(label(copies, spaces, new Set(["b"]))).toBe("Free 300 MB in 1 copy");
    expect(label(copies, spaces, new Set())).toBe("Tick copies to free");
  });

  it("doesn't wait for copies that aren't ticked", () => {
    expect(label(copies, [["b", space(300)]], new Set(["b"]))).toBe("Free 300 MB in 1 copy");
  });

  it("leaves out a ticked copy that's in use", () => {
    const busy = [copy("a", { running: true }), copy("b", working), copy("c")];
    const choice = copySpaceChoice(busy, new Map([["a", space(9)], ["b", space(9)], ["c", space(4)]]), all);
    expect(choice.chosen.map((p) => p.name)).toEqual(["c"]);
    expect(choice.label).toBe("Free 4 MB in 1 copy");
  });
});
