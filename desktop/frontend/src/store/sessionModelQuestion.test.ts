import { expect, it } from "vitest";

import type { ProjectInfo } from "../types";
import type { ProjectClaudeTabs } from "./projectClaudeTabs";
import { familyOf, sessionsOf } from "./sessionModelQuestion";

const projects = [
  { name: "storefront" },
  { name: "storefront-a", parentName: "storefront" },
  { name: "storefront-b", parentName: "storefront" },
  { name: "api" },
] as ProjectInfo[];
const tabs = (...ids: string[]): ProjectClaudeTabs => ({ ids, selected: ids[0] ?? null, working: [], waiting: [] });
const open = { storefront: tabs("t1", "t2"), "storefront-a": tabs("t3"), "storefront-b": tabs(), api: tabs("t9") };

it("takes a project with its copies, whichever of them asks", () => {
  expect(familyOf("storefront", projects)).toEqual(["storefront", "storefront-a", "storefront-b"]);
  expect(familyOf("storefront-a", projects)).toEqual(familyOf("storefront", projects));
  expect(familyOf("api", projects)).toEqual(["api"]);
});

it("lists the sessions of the projects asked for, and leaves out the ones with none", () => {
  expect(sessionsOf(["storefront", "storefront-a", "storefront-b"], open)).toEqual([
    { projectName: "storefront", ids: ["t1", "t2"] },
    { projectName: "storefront-a", ids: ["t3"] },
  ]);
  expect(sessionsOf(["api", "storefront"], open).map((p) => p.projectName)).toEqual(["api", "storefront"]);
  expect(sessionsOf(["api"], {})).toEqual([]);
});
