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
  duplicate: vi.fn(),
  shareTab: vi.fn(),
  checkUpdates: vi.fn(),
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

  it("duplicates the project on screen or starts a worktree from it, with the menu's chord", () => {
    const a = acts();
    const items = commandItems({ name: "web", label: "Web", duplicateShortcut: "⌘D" }, a);
    const duplicate = items.find((i) => i.id === "command:duplicate")!;
    expect(duplicate.shortcut).toBe("⌘D");
    duplicate.open.run();
    items.find((i) => i.id === "command:worktree")!.open.run();
    expect(a.duplicate).toHaveBeenNthCalledWith(1, "web", "copy");
    expect(a.duplicate).toHaveBeenNthCalledWith(2, "web", "worktree");
  });

  it("shares the tab in front, and offers nothing to share without one", () => {
    const a = acts();
    const items = commandItems({ name: "web", label: "Web", tab: { id: "t1", label: "Claude" } }, a);
    const share = items.find((i) => i.id === "command:share-tab")!;
    expect(share.detail).toBe("Claude · Web");
    share.open.run();
    expect(a.shareTab).toHaveBeenCalledWith("web", "t1", "Claude");
    expect(commandItems({ name: "web", label: "Web", tab: null }, a).some((i) => i.id === "command:share-tab")).toBe(false);
  });

  it("checks for updates from anywhere", () => {
    const a = acts();
    commandItems(null, a).find((i) => i.title === "Check for updates")!.open.run();
    expect(a.checkUpdates).toHaveBeenCalledOnce();
  });
});
