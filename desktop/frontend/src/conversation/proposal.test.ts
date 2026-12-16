import { describe, expect, it } from "vitest";
import { conversationRows } from "./rows";
import { proposalGist, proposalHeld, proposalState } from "./proposal";
import type { ConversationItem, ToolItem } from "./types";

const proposal = (state: ToolItem["state"]): ToolItem => ({
  id: "p1",
  kind: "tool",
  what: "other",
  verb: "Proposing a plan",
  state,
  plan: "# Ship it\n\n1. Build\n2. Test",
});

describe("proposalState", () => {
  it("waits on the reader only while the turn is on", () => {
    expect(proposalState(proposal("running"), true)).toBe("waiting");
    expect(proposalState(proposal("running"), false)).toBe("declined");
    expect(proposalState(proposal("done"), false)).toBe("approved");
    expect(proposalState(proposal("failed"), true)).toBe("declined");
  });

  it("holds a long plan to its start", () => {
    expect(proposalHeld("a\nb\nc")).toBe(false);
    expect(proposalHeld(Array.from({ length: 12 }, (_, i) => `${i + 1}. step`).join("\n"))).toBe(true);
  });
});

describe("proposalGist", () => {
  it("names the plan by its first words and counts its steps", () => {
    expect(proposalGist("# Ship `v2`\n\nWhy.\n\n1. Build\n   1. Lint\n2. Test")).toEqual({ title: "Ship v2", steps: 2 });
  });

  it("leaves out a title's own word for a plan", () => {
    expect(proposalGist("# Plan: ship it").title).toBe("ship it");
    expect(proposalGist("## Implementation plan\n\nShip it.").title).toBe("Ship it.");
    expect(proposalGist("# Planner fixes").title).toBe("Planner fixes");
  });

  it("counts no steps where the numbers start over, or sit in a code block", () => {
    expect(proposalGist("# Ship it\n1. Build\n2. Test\n\n## Later\n1. Tidy").steps).toBe(0);
    expect(proposalGist("# Ship it\n```\n1. a\n2. b\n```").steps).toBe(0);
    expect(proposalGist("").title).toBe("");
  });
});

describe("a proposed plan's row", () => {
  const read = (id: string): ToolItem => ({ id, kind: "tool", what: "read", verb: "Read", subject: `${id}.ts`, state: "done" });
  const items: ConversationItem[] = [
    { id: "q", kind: "prompt", text: "Plan the release" },
    read("r1"),
    read("r2"),
    proposal("done"),
    { id: "e1", kind: "tool", what: "edit", verb: "Edited", subject: "a.ts", state: "done" },
    { id: "a", kind: "text", text: "Shipped." },
  ];

  it("stands under its prompt, out of the finished turn's fold", () => {
    const rows = conversationRows(items, false);
    expect(rows.map((row) => row.kind)).toEqual(["item", "proposal", "work", "item"]);
    const work = rows[2].kind === "work" ? rows[2].work : undefined;
    expect(JSON.stringify(work?.rows)).not.toContain("Proposing a plan");
  });

  it("is a row of its own in the live turn", () => {
    const rows = conversationRows(items.slice(0, 4).map((item) => (item.id === "p1" ? proposal("running") : item)), true);
    expect(rows.map((row) => row.kind)).toEqual(["item", "steps", "proposal"]);
  });
});
