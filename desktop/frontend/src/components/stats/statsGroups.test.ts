import { describe, expect, it } from "vitest";
import { REMOVED_PROJECTS, countProjects, groupOf, removedName } from "./statsGroups";

const copies = { "web-a": "web", "web-b": "web" };

describe("statsGroups", () => {
  it("counts a copy as its original and a removed project as removed", () => {
    expect(groupOf("web-a", copies)).toBe("web");
    expect(groupOf("web", copies)).toBe("web");
    expect(groupOf("web-a")).toBe("web-a");
    expect(groupOf("Removed projects/web-c", copies)).toBe(REMOVED_PROJECTS);
  });

  it("names a removed project", () => {
    expect(removedName("Removed projects/web-c")).toBe("web-c");
    expect(removedName("web")).toBeNull();
  });

  it("says how many projects worked, not how many copies", () => {
    expect(countProjects(["web", "web-a", "web-b", "api"], copies)).toBe(2);
    expect(countProjects(["web", "Removed projects/x", "Removed projects/y"])).toBe(3);
  });
});
