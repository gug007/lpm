import { describe, expect, it } from "vitest";
import {
  addedMessage,
  appColor,
  appLabels,
  appsPhrase,
  lastAgent,
  protectedNote,
  recentFolders,
  usedLine,
  type RecentFolder,
} from "./recentFolders";

const folder = (name: string, labels: string[]): RecentFolder => ({
  path: `/Users/me/code/${name}`,
  name,
  stack: null,
  uses: labels.map((label) => ({ app: label.toLowerCase(), label, usedAt: null })),
  protectedPlace: null,
});

describe("usedLine", () => {
  const now = Date.UTC(2026, 11, 1, 12);
  it("adds how long ago when the app keeps a time", () => {
    expect(usedLine({ app: "cursor", label: "Cursor", usedAt: Date.now() - 12 * 60_000 })).toBe("Cursor · 12m ago");
  });
  it("is just the app when there's no time or the time is in the future", () => {
    expect(usedLine({ app: "vscode", label: "VS Code", usedAt: null }, now)).toBe("VS Code");
    expect(usedLine({ app: "vscode", label: "VS Code", usedAt: now + 60_000 }, now)).toBe("VS Code");
  });
});

describe("appsPhrase", () => {
  it("names up to three apps", () => {
    expect(appsPhrase([])).toBe("");
    expect(appsPhrase(["Cursor"])).toBe("Cursor");
    expect(appsPhrase(["Cursor", "Codex"])).toBe("Cursor and Codex");
    expect(appsPhrase(["Cursor", "Claude Code", "Codex"])).toBe("Cursor, Claude Code and Codex");
  });
  it("names two and counts the rest past three", () => {
    expect(appsPhrase(["Cursor", "Claude Code", "Codex", "Zed"])).toBe("Cursor, Claude Code and 2 more apps");
    expect(appsPhrase(["A", "B", "C", "D", "E"])).toBe("A, B and 3 more apps");
  });
});

describe("appLabels", () => {
  it("lists each app once, in the order folders mention them", () => {
    expect(appLabels([folder("a", ["Cursor", "Claude Code"]), folder("b", ["Codex", "Cursor"])])).toEqual([
      "Cursor",
      "Claude Code",
      "Codex",
    ]);
  });
});

describe("lastAgent", () => {
  const all = { claude: true, codex: true, gemini: true, opencode: true };
  const used = (...apps: string[]) => folder("a", apps);
  it("is the newest agent used there, past any editor", () => {
    expect(lastAgent(used("cursor", "codex", "claude"), all)?.value).toBe("codex");
  });
  it("leaves out an agent that isn't installed", () => {
    expect(lastAgent(used("claude", "codex"), { ...all, claude: false })?.value).toBe("codex");
    expect(lastAgent(used("claude"), {})).toBeNull();
  });
  it("is nothing for a folder only editors opened", () => {
    expect(lastAgent(used("cursor", "vscode"), all)).toBeNull();
  });
});

describe("addedMessage", () => {
  it("lists a few names and counts many", () => {
    expect(addedMessage(["shop"])).toBe("Added shop");
    expect(addedMessage(["shop", "api"])).toBe("Added shop and api");
    expect(addedMessage(["a", "b", "c"])).toBe("Added a, b and c");
    expect(addedMessage(["a", "b", "c", "d", "e"])).toBe("Added 5 projects");
  });
});

describe("protectedNote", () => {
  it("reads naturally for folders and drives", () => {
    expect(protectedNote("Documents")).toBe("In Documents. macOS asks for access when you add it");
    expect(protectedNote("an external drive")).toBe("On an external drive. macOS asks for access when you add it");
  });
});

describe("recentFolders and appColor", () => {
  it("treats anything but a list as none", () => {
    expect(recentFolders(null)).toEqual([]);
    expect(recentFolders([folder("a", [])])).toHaveLength(1);
  });
  it("falls back to the muted color for an unknown app", () => {
    expect(appColor("claude")).toBe("var(--accent-claude)");
    expect(appColor("nope")).toBe("var(--text-muted)");
  });
});
