import { describe, expect, it } from "vitest";
import { boardLaneOf, boardLanes, withLaneDetails } from "./boardLanes";
import type { BoardCard, BoardGroup } from "./boardModel";
import { normalizeRowLayout } from "./sidebarRowLayout";
import type { ProjectInfo, PullRequestInfo } from "./types";

const pr = (state: PullRequestInfo["state"]): PullRequestInfo => ({ number: 42, url: "", state, title: "Billing", isDraft: false });

const card = (key: string, group: BoardGroup): BoardCard =>
  ({ key, group, project: { name: key, root: `/p/${key}` } as ProjectInfo, agent: { key } }) as BoardCard;

describe("boardLaneOf", () => {
  it("puts an agent that asks or failed in Needs you, whatever its branch holds", () => {
    expect(boardLaneOf("needs-you", pr("MERGED"))).toBe("needs-you");
    expect(boardLaneOf("error", pr("OPEN"))).toBe("needs-you");
  });

  it("keeps an agent at work in Working, even with its pull request open", () => {
    expect(boardLaneOf("working", pr("OPEN"))).toBe("working");
  });

  it("places a finished agent by its branch's pull request", () => {
    for (const group of ["done", "seen", "idle"] as const) {
      expect(boardLaneOf(group, null)).toBe("review");
      expect(boardLaneOf(group, pr("CLOSED"))).toBe("review");
      expect(boardLaneOf(group, pr("OPEN"))).toBe("pr");
      expect(boardLaneOf(group, pr("MERGED"))).toBe("merged");
    }
  });
});

describe("boardLanes", () => {
  it("gives every lane in order, each with its cards in the board's order", () => {
    const cards = [card("a", "done"), card("b", "needs-you"), card("c", "seen"), card("d", "working"), card("e", "idle")];
    const prs: Record<string, PullRequestInfo> = { "/p/c": pr("OPEN"), "/p/e": pr("MERGED") };
    const lanes = boardLanes(cards, (p) => prs[p.root] ?? null);
    expect(lanes.map((l) => [l.lane, l.cards.map((c) => c.key)])).toEqual([
      ["needs-you", ["b"]],
      ["working", ["d"]],
      ["review", ["a"]],
      ["pr", ["c"]],
      ["merged", ["e"]],
    ]);
  });
});

describe("withLaneDetails", () => {
  it("asks for the pull request and the changes without moving the cards' own lines", () => {
    const row = normalizeRowLayout(null);
    const fetched = withLaneDetails(row);
    expect(fetched.lines.slice(0, row.lines.length)).toEqual(row.lines);
    expect(fetched.lines.at(-1)).toEqual({ left: ["changes", "pr"], right: [] });
  });
});
