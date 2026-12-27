import { describe, expect, it } from "vitest";
import type { NameRules } from "./entryName";
import { planEntry } from "./entryPlan";
import type { NameEdit } from "./treeEdits";
import type { Listing } from "./treeModel";

const MAC: NameRules = { caseSensitive: false, windows: false };
const LINUX: NameRules = { caseSensitive: true, windows: false };
const WINDOWS: NameRules = { caseSensitive: false, windows: true };

const listed = (...names: string[]): Listing => ({
  status: "ready",
  entries: names.map((name) => ({ name: name.replace(/\/$/, ""), isDir: name.endsWith("/") })),
});
const LISTINGS = new Map<string, Listing>([
  ["", listed("src/", "docs/", "next.config.ts")],
  ["src", listed("lib/", "a.ts")],
  ["src/lib", listed("billing.ts")],
]);
const config: NameEdit = { kind: "rename", path: "next.config.ts", isDir: false };
const inLib: NameEdit = { kind: "create", dir: "src/lib", isDir: false };

describe("planEntry", () => {
  it("leaves a plain name where it is", () => {
    expect(planEntry(" next.ts ", config, LISTINGS, MAC)).toMatchObject({ path: "next.ts", problem: null, goesTo: null });
    expect(planEntry("src", config, LISTINGS, MAC).problem).toBe("src already exists");
  });

  it("moves to the folder a path names, saying which folders are new", () => {
    expect(planEntry("src/next.ts", config, LISTINGS, MAC)).toMatchObject({
      path: "src/next.ts",
      problem: null,
      goesTo: { dir: "src", newFolders: 0 },
      look: null,
    });
    expect(planEntry("src/config/next.ts", config, LISTINGS, MAC)).toMatchObject({
      path: "src/config/next.ts",
      goesTo: { dir: "src/config", newFolders: 1 },
    });
    expect(planEntry("a/b/c.ts", inLib, LISTINGS, MAC)).toMatchObject({
      path: "src/lib/a/b/c.ts",
      goesTo: { dir: "src/lib/a/b", newFolders: 2 },
    });
  });

  it("goes up as far as the top of the project", () => {
    expect(planEntry("../../c.ts", inLib, LISTINGS, MAC)).toMatchObject({
      path: "c.ts",
      problem: null,
      goesTo: { dir: "", newFolders: 0 },
    });
    for (const typed of ["../../../c.ts", "/etc/c.ts"]) {
      expect(planEntry(typed, inLib, LISTINGS, MAC).problem).toBe("Type a path inside the project");
    }
    expect(planEntry("C:\\c.ts", inLib, LISTINGS, WINDOWS).problem).toBe("Type a path inside the project");
  });

  it("refuses what is in the way", () => {
    expect(planEntry("src/a.ts", config, LISTINGS, MAC).problem).toBe("a.ts already exists");
    expect(planEntry("src/a.ts/x", config, LISTINGS, MAC).problem).toBe("src/a.ts is a file");
    const src: NameEdit = { kind: "rename", path: "src", isDir: true };
    expect(planEntry("src/inner", src, LISTINGS, MAC).problem).toBe("Can't move src into itself");
  });

  it("keeps the name when a rename ends in a folder", () => {
    expect(planEntry("src/", config, LISTINGS, MAC)).toMatchObject({
      path: "src/next.config.ts",
      problem: null,
      unfinished: true,
    });
    expect(planEntry("sub/", inLib, LISTINGS, MAC)).toMatchObject({ problem: null, unfinished: true });
    expect(planEntry("sub/", { ...inLib, isDir: true }, LISTINGS, MAC)).toMatchObject({
      path: "src/lib/sub",
      unfinished: false,
    });
  });

  it("asks for a folder that isn't listed yet before calling anything new", () => {
    expect(planEntry("docs/api/x.md", config, LISTINGS, MAC)).toMatchObject({
      look: "docs",
      goesTo: { dir: "docs/api", newFolders: 0 },
    });
    expect(planEntry("docs/x.md", config, LISTINGS, MAC).look).toBe("docs");
  });

  it("finds folders the way the disk tells names apart", () => {
    expect(planEntry("SRC/x.ts", config, LISTINGS, MAC).path).toBe("src/x.ts");
    expect(planEntry("SRC/x.ts", config, LISTINGS, LINUX).goesTo).toEqual({ dir: "SRC", newFolders: 1 });
    expect(planEntry("src\\x.ts", config, LISTINGS, WINDOWS).path).toBe("src/x.ts");
    expect(planEntry("src\\x.ts", config, LISTINGS, MAC).problem).toBe("A name can't contain / or \\");
  });
});
