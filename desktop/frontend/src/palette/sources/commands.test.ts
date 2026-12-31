import { describe, expect, it, vi } from "vitest";
import { queryTokens, rankItems } from "../match";
import { commandItems, type CommandActs } from "./commands";

const acts = (): CommandActs => ({
  view: vi.fn(),
  settingsTab: vi.fn(),
  todos: vi.fn(),
  usage: vi.fn(),
  addProject: vi.fn(),
  connectPhone: vi.fn(),
  lessons: vi.fn(),
  feedback: vi.fn(),
  toggleSidebar: vi.fn(),
  board: vi.fn(),
  projectView: vi.fn(),
  skillsTab: vi.fn(),
  resumeSession: vi.fn(),
  duplicate: vi.fn(),
  joinSharedTab: vi.fn(),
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

  it("finds the project's past sessions by any word for them", () => {
    const a = acts();
    const items = commandItems({ name: "web", label: "Web" }, a);
    for (const word of ["resume", "past", "history", "reopen", "continue"]) {
      expect(rankItems(items, queryTokens(word)).map((r) => r.item.id)).toContain("command:resume-session");
    }
    const row = items.find((i) => i.id === "command:resume-session")!;
    expect(row).toMatchObject({ title: "Resume session…", detail: "Web" });
    row.open.run();
    expect(a.resumeSession).toHaveBeenCalledWith("web");
    expect(commandItems(null, a).map((i) => i.id)).not.toContain("command:resume-session");
  });

  it("finds Stats by what things cost and Usage by the plan's limits, each saying which it is", () => {
    const items = commandItems({ name: "web", label: "Web" }, acts());
    const found = (word: string) => rankItems(items, queryTokens(word)).map((r) => r.item.id);
    for (const word of ["cost", "tokens", "spend", "price", "money"]) {
      expect(found(word)[0], word).toBe("command:stats");
      expect(found(word), word).not.toContain("command:usage");
    }
    expect(found("limits")[0]).toBe("command:usage");
    expect(found("usage")[0]).toBe("command:usage");
    expect(items.find((i) => i.id === "command:usage")).toMatchObject({ detail: "Plan limits" });
    expect(items.find((i) => i.id === "command:stats")).toMatchObject({ detail: "Tokens and cost" });
  });

  it("joins a shared tab, found by what the person was sent", () => {
    const a = acts();
    const items = commandItems(null, a);
    for (const words of ["join", "invite", "shared", "link"]) {
      const found = rankItems(items, queryTokens(words)).map((r) => r.item.id);
      expect(found).toContain("command:join-tab");
    }
    items.find((i) => i.id === "command:join-tab")!.open.run();
    expect(a.joinSharedTab).toHaveBeenCalledOnce();
  });

  it("finds the project's sites and logins, unless its agents browse on another computer", () => {
    const a = acts();
    const items = commandItems({ name: "web", label: "Web", hasSites: true }, a);
    for (const word of ["sign", "sign in", "login", "password", "site", "browser", "chrome"]) {
      expect(rankItems(items, queryTokens(word))[0].item.id, word).toBe("command:sites");
    }
    const row = items.find((i) => i.id === "command:sites")!;
    expect(row).toMatchObject({ title: "Browser & sign-ins", detail: "Web" });
    row.open.run();
    expect(a.projectView).toHaveBeenCalledWith("web", "sites");
    expect(commandItems({ name: "ssh", label: "ssh" }, a).some((i) => i.id === "command:sites")).toBe(false);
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

  it("finds Lessons by its name and by what people look for instead, and opens the page", () => {
    const a = acts();
    const items = commandItems(null, a);
    const found = (query: string) => rankItems(items, queryTokens(query)).map((r) => r.item.title);
    for (const query of ["lessons", "videos", "tutorial", "learn", "how to"]) expect(found(query)[0], query).toBe("Lessons");
    expect(found("help").slice(0, 2)).toEqual(["Lessons", "Get support…"]);
    items.find((i) => i.title === "Lessons")!.open.run();
    expect(a.lessons).toHaveBeenCalledOnce();
  });

  it("checks for updates from anywhere", () => {
    const a = acts();
    commandItems(null, a).find((i) => i.title === "Check for updates")!.open.run();
    expect(a.checkUpdates).toHaveBeenCalledOnce();
  });
});
