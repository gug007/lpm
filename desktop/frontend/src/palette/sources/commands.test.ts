import { describe, expect, it, vi } from "vitest";
import { commandItems, type CommandActs } from "./commands";

const acts = (): CommandActs => ({
  view: vi.fn(),
  settingsTab: vi.fn(),
  todos: vi.fn(),
  usage: vi.fn(),
  addProject: vi.fn(),
  connectPhone: vi.fn(),
  feedback: vi.fn(),
  toggleSidebar: vi.fn(),
  board: vi.fn(),
  projectView: vi.fn(),
  skillsTab: vi.fn(),
});

describe("commandItems", () => {
  it("opens the project's Skills tab on its skills or its MCP servers", () => {
    const a = acts();
    const items = commandItems({ name: "web", label: "Web" }, a);
    items.find((i) => i.title === "MCP servers")!.open.run();
    items.find((i) => i.title === "Skills")!.open.run();
    expect(a.skillsTab).toHaveBeenNthCalledWith(1, "web", "mcp");
    expect(a.skillsTab).toHaveBeenNthCalledWith(2, "web", "skills");
  });

  it("still opens the config, notes and memory views", () => {
    const a = acts();
    const items = commandItems({ name: "web", label: "Web" }, a);
    items.find((i) => i.id === "command:config")!.open.run();
    items.find((i) => i.id === "command:memory")!.open.run();
    expect(a.projectView).toHaveBeenNthCalledWith(1, "web", "config");
    expect(a.projectView).toHaveBeenNthCalledWith(2, "web", "memory");
  });

  it("leaves project places out with no project on screen", () => {
    const titles = commandItems(null, acts()).map((i) => i.title);
    expect(titles).not.toContain("MCP servers");
    expect(titles).toContain("Settings");
  });
});
