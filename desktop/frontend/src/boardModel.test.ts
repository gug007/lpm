import { describe, expect, it } from "vitest";
import { boardCardOf, boardCardsOf, boardGroupOf, boardProjects, boardSections, previewShown, stepCard } from "./boardModel";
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

  it("calls idle agents and quiet pinned tabs idle", () => {
    expect(boardGroupOf(row("a", { state: "idle" }))).toBe("idle");
    expect(boardGroupOf(row("a", { quiet: "ended", state: "done" }))).toBe("idle");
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

describe("boardCardOf", () => {
  it("speaks for the most urgent agent, the first tab of equals, and counts the rest", () => {
    const card = boardCardOf(project("x"), [row("a", { state: "done", seenAt: 1 }), row("b", { state: "error" }), row("c", { state: "error" })]);
    expect(card).toMatchObject({ key: "x", more: 2, group: "error" });
    expect(card.agent?.key).toBe("b");
  });

  it("is a quiet card with no agent", () => {
    expect(boardCardOf(project("x"), [])).toMatchObject({ agent: null, more: 0, group: null });
  });
});

describe("boardSections", () => {
  const none = () => [];
  const names = (sections: ReturnType<typeof boardSections>) => sections.map((s) => s.cards.map((c) => c.key));

  it("lists every project as the sidebar does, copies of copies under their original", () => {
    const layout = { order: ["web", "api"], groups: [] };
    expect(names(boardSections(layout, projects, none))).toEqual([["web"], ["api", "api-2", "api-3"]]);
  });

  it("marks a nested copy with its parent so it sorts among its siblings", () => {
    const sections = boardSections({ order: ["api"], groups: [] }, projects, none);
    expect(sections[0].cards.map((c) => c.parent)).toEqual([undefined, "api", "api-2"]);
  });

  it("puts a folder's members under it, a copy placed there on its own", () => {
    const layout = { order: ["group:g", "web"], groups: [{ id: "g", name: "Work", members: ["api-3", "api"] }] };
    const sections = boardSections(layout, projects, none);
    expect(names(sections)).toEqual([["api-3"], ["api", "api-2"], ["web"]]);
    expect(sections.map((s) => s.folder?.name ?? null)).toEqual(["Work", "Work", null]);
  });

  it("leaves no project off that the order doesn't name yet", () => {
    expect(names(boardSections({ order: ["peer:mac"], groups: [] }, projects, none))).toEqual([["api", "api-2", "api-3"], ["web"]]);
  });

  it("gives each card its project's agents", () => {
    const sections = boardSections({ order: [], groups: [] }, [project("x")], () => [row("1"), row("2")]);
    expect(boardCardsOf(sections)[0]).toMatchObject({ more: 1, group: "working" });
  });
});

describe("previewShown", () => {
  const card = { key: "k", group: "working" as const };

  it("never shows on a card with no agent", () => {
    expect(previewShown({ key: "k", group: null }, [], { k: true })).toBe(false);
  });

  it("follows the card's group unless the card was set on its own", () => {
    expect(previewShown(card, [], {})).toBe(true);
    expect(previewShown(card, ["working"], {})).toBe(false);
    expect(previewShown(card, ["working"], { k: true })).toBe(true);
    expect(previewShown(card, [], { k: false })).toBe(false);
  });
});

describe("stepCard", () => {
  const cards = ["1", "2", "3"].map((name) => boardCardOf(project(name), [row(name)]));

  it("wraps at either end", () => {
    expect(stepCard(cards, "3", 1)?.key).toBe("1");
    expect(stepCard(cards, "1", -1)?.key).toBe("3");
    expect(stepCard(cards, "1", 1)?.key).toBe("2");
  });

  it("starts from the first card when the open one left the board", () => {
    expect(stepCard(cards, "gone", 1)?.key).toBe("1");
    expect(stepCard([], "gone", 1)).toBeNull();
  });
});
