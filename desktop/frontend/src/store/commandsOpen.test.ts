// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { loadSkillsTabView } from "../components/commands/skillsTabView";
import { useCommandsOpen } from "./commandsOpen";

describe("useCommandsOpen", () => {
  beforeEach(() => {
    localStorage.clear();
    useCommandsOpen.setState({ open: null, draft: null, view: null });
  });

  it("turns the Skills tab back to its skills for a request, even after MCP servers were shown", () => {
    useCommandsOpen.getState().request("web", undefined, "mcp");
    expect(useCommandsOpen.getState().take("view", "web")).toBe("mcp");
    expect(loadSkillsTabView()).toBe("mcp");

    useCommandsOpen.getState().request("web", "Summarize the diff");
    expect(loadSkillsTabView()).toBe("skills");
    expect(useCommandsOpen.getState().take("view", "web")).toBe("skills");
    expect(useCommandsOpen.getState().take("draft", "web")).toBe("Summarize the diff");
  });

  it("hands the view to its own project's tab once", () => {
    useCommandsOpen.getState().request("web", undefined, "mcp");
    expect(useCommandsOpen.getState().take("view", "api")).toBeNull();
    expect(useCommandsOpen.getState().take("view", "web")).toBe("mcp");
    expect(useCommandsOpen.getState().take("view", "web")).toBeNull();
  });
});
