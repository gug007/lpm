import { describe, expect, it, vi } from "vitest";

vi.mock("./app", () => ({ useAppStore: { getState: () => ({ projects: [] }) } }));

import type { ProjectInfo } from "../types";
import type { ProjectClaudeTabs } from "./projectClaudeTabs";
import { familySessions, unopenedInFamily } from "./sessionModelQuestion";

const projects = [
  { name: "storefront" },
  { name: "storefront-a", parentName: "storefront" },
  { name: "storefront-b", parentName: "storefront" },
  { name: "api" },
] as ProjectInfo[];
const tabs = (...ids: string[]): ProjectClaudeTabs => ({ ids, selected: ids[0] ?? null, working: [] });
const open = { storefront: tabs("t1", "t2"), "storefront-a": tabs("t3"), "storefront-b": tabs(), api: tabs("t9") };

describe("familySessions", () => {
  it("lists the project's sessions, then its copies', and leaves out the ones with none", () => {
    expect(familySessions("storefront", projects, open).map((p) => [p.projectName, p.ids])).toEqual([
      ["storefront", ["t1", "t2"]],
      ["storefront-a", ["t3"]],
    ]);
  });

  it("lists the same family when asked from a copy", () => {
    expect(familySessions("storefront-a", projects, open)).toEqual(familySessions("storefront", projects, open));
  });

  it("has nothing for a family with no session open", () => {
    expect(familySessions("api", projects, {})).toEqual([]);
  });
});

it("counts the copies not opened yet, whichever of the family asks", () => {
  const { "storefront-b": _closed, ...some } = open;
  expect(unopenedInFamily("storefront", projects, some)).toBe(1);
  expect(unopenedInFamily("storefront-a", projects, some)).toBe(1);
  expect(unopenedInFamily("storefront", projects, open)).toBe(0);
});
