import { describe, expect, it } from "vitest";
import { boardCards, boardGroupOf, boardProjects, previewShown, stepCard } from "./boardModel";
import type { SidebarAgentRow } from "./sidebarAgents";
import type { ProjectInfo } from "./types";

const project = (name: string, parentName?: string) => ({ name, root: `/p/${name}`, parentName }) as ProjectInfo;

const row = (key: string, over: Partial<SidebarAgentRow> = {}): SidebarAgentRow => ({
  key,
  state: "working",
  title: key,
  provider: "Claude Code",
  terminalId: `t-${key}`,
  since: 1_000,
  shared: [],
  holdsError: false,
  keys: [key],
  ...over,
});

const projects = [project("api"), project("api-2", "api"), project("api-3", "api-2"), project("web")];

describe("boardGroupOf", () => {
  it("keeps a finish already opened apart as seen", () => {
    expect(boardGroupOf(row("a", { state: "done" }))).toBe("done");
    expect(boardGroupOf(row("a", { state: "done", seenAt: 5 }))).toBe("seen");
    expect(boardGroupOf(row("a", { state: "error", seenAt: 5 }))).toBe("seen");
  });

  it("leaves idle agents and quiet pinned tabs to the idle fold", () => {
    expect(boardGroupOf(row("a", { state: "idle" }))).toBeNull();
    expect(boardGroupOf(row("a", { quiet: "ended", state: "done" }))).toBeNull();
  });
});

describe("boardProjects", () => {
  it("scopes to an original and every copy of it, copies of copies too", () => {
    expect(boardProjects(projects, "api", "project").map((p) => p.name)).toEqual(["api", "api-2", "api-3"]);
    expect(boardProjects(projects, "web", "project").map((p) => p.name)).toEqual(["web"]);
  });

  it("covers every project when asked, or with no original to scope to", () => {
    expect(boardProjects(projects, "web", "all")).toHaveLength(4);
    expect(boardProjects(projects, null, "project")).toHaveLength(4);
  });
});

describe("boardCards", () => {
  const agents: Record<string, SidebarAgentRow[]> = {
    api: [row("a1", { state: "done", seenAt: 9 }), row("a2", { state: "working" })],
    "api-2": [row("b1", { state: "needs-you" }), row("b2", { state: "idle" })],
    "api-3": [row("c1", { state: "idle" })],
    web: [row("w1", { state: "done" }), row("w2", { state: "error" })],
  };
  const agentsOf = (name: string) => agents[name] ?? [];

  it("puts what needs the user first, then problems, finishes, work and what was seen", () => {
    const { cards } = boardCards(projects, agentsOf, "status");
    expect(cards.map((c) => c.agent.key)).toEqual(["b1", "w2", "w1", "a2", "a1"]);
  });

  it("keeps the sidebar's order when sorted by hand", () => {
    const { cards } = boardCards(projects, agentsOf, "manual");
    expect(cards.map((c) => c.agent.key)).toEqual(["a1", "a2", "b1", "w1", "w2"]);
  });

  it("folds away projects with nothing at work", () => {
    expect(boardCards(projects, agentsOf, "status").idle.map((p) => p.name)).toEqual(["api-3"]);
  });

  it("keys a card by its project as well as its agent", () => {
    const { cards } = boardCards([project("x"), project("y")], () => [row("same")], "manual");
    expect(new Set(cards.map((c) => c.key)).size).toBe(2);
  });
});

describe("previewShown", () => {
  const card = { key: "k", group: "working" as const };

  it("follows the card's group unless the card was set on its own", () => {
    expect(previewShown(card, [], {})).toBe(true);
    expect(previewShown(card, ["working"], {})).toBe(false);
    expect(previewShown(card, ["working"], { k: true })).toBe(true);
    expect(previewShown(card, [], { k: false })).toBe(false);
  });
});

describe("stepCard", () => {
  const { cards } = boardCards([project("x")], () => [row("1"), row("2"), row("3")], "manual");

  it("wraps at either end", () => {
    expect(stepCard(cards, cards[2].key, 1)?.agent.key).toBe("1");
    expect(stepCard(cards, cards[0].key, -1)?.agent.key).toBe("3");
    expect(stepCard(cards, cards[0].key, 1)?.agent.key).toBe("2");
  });

  it("starts from the first card when the open one left the board", () => {
    expect(stepCard(cards, "gone", 1)?.agent.key).toBe("1");
    expect(stepCard([], "gone", 1)).toBeNull();
  });
});
