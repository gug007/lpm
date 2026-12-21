import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({}));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { projectCodexAccount } from "./codexProjectAccount";
import type { ProjectInfo } from "./types";

const project = (over: Partial<ProjectInfo>) => ({ name: "api", ...over }) as ProjectInfo;
const accounts = [{ id: "work", label: "Work" }];

describe("projectCodexAccount", () => {
  const parent = project({ name: "api", codexAccount: "work" });
  const of = (p: ProjectInfo) => projectCodexAccount(p, [parent, p], accounts);

  it("goes by the project, then its parent, then the main login", () => {
    expect(of(parent)).toBe("work");
    expect(of(project({ name: "api-1", parentName: "api" }))).toBe("work");
    expect(of(project({ name: "api-1", parentName: "api", codexAccount: "" }))).toBe("default");
    expect(of(project({ name: "web" }))).toBe("default");
  });

  it("falls back to the main login for a removed account, and has none over SSH", () => {
    expect(of(project({ name: "web", codexAccount: "gone" }))).toBe("default");
    expect(of(project({ name: "box", isRemote: true, codexAccount: "work" }))).toBeNull();
  });
});
