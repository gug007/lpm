import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({}));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { projectsAndFollowersText } from "./projectsText";
import type { ProjectInfo } from "./types";

const projects = [
  { name: "web" },
  { name: "web-1", parentName: "web" },
  { name: "web-2", parentName: "web" },
  { name: "web-3", parentName: "web", claudeAccount: "work" },
  { name: "api", label: "Billing API" },
  { name: "api-1", parentName: "api" },
  { name: "docs" },
] as ProjectInfo[];
const text = (...names: string[]) => projectsAndFollowersText(names, projects);

describe("projectsAndFollowersText", () => {
  it("names a project, and counts the copies that follow it", () => {
    expect(text("docs")).toBe("docs");
    expect(text("api")).toBe("Billing API and 1 copy that follows it");
    expect(text("web")).toBe("web and the 2 copies that follow it");
  });

  it("counts several projects, and the copies that follow any of them", () => {
    expect(text("docs", "web-3")).toBe("2 projects");
    expect(text("web", "api")).toBe("2 projects and the 3 copies that follow them");
  });

  it("counts a copy picked along with its parent once", () => {
    expect(text("web", "web-1")).toBe("2 projects and 1 copy that follows them");
    expect(text("api", "api-1")).toBe("2 projects");
  });
});
