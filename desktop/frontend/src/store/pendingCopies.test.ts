import { describe, expect, it } from "vitest";
import type { PendingDuplicate, ProjectInfo } from "../types";
import { pendingCopyNames, stillUnlisted } from "./pendingCopies";

const projects = [
  { name: "saas-app", label: "SaaS app" },
  { name: "saas-app-a1", parentName: "saas-app", label: "Invites" },
  { name: "saas-app-pr842", parentName: "saas-app" },
] as ProjectInfo[];
const named = (source: string, label: string, id: string) => pendingCopyNames(projects, source, { label, id });

describe("the name of a copy that isn't made yet", () => {
  it("is the one typed for it", () => {
    expect(named("saas-app", "Trial end date", "b2")).toEqual({ name: "saas-app-b2", label: "Trial end date" });
  });

  it("follows its original's name otherwise, as its row will", () => {
    expect(named("saas-app", "", "b2").label).toBe("SaaS app-b2");
    expect(named("saas-app-a1", "", "b2")).toEqual({ name: "saas-app-b2", label: "SaaS app-b2" });
    expect(named("saas-app", "", "pr842").name).toBe("saas-app-pr842-2");
  });

  it("goes once the copy is listed", () => {
    const pending = ["saas-app-a1", "saas-app-b2"].map((name) => ({ name }) as PendingDuplicate);
    expect(stillUnlisted(pending, projects)).toEqual([pending[1]]);
  });
});
