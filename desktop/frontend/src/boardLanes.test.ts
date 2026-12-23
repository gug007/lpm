import { describe, expect, it } from "vitest";
import { boardLaneOf, boardLanes, canOpenPr, shipStep, shownCards, withLaneDetails, type LaneGit } from "./boardLanes";
import type { BoardCard, BoardGroup } from "./boardModel";
import type { OriginStatus } from "./originStatus";
import { normalizeRowLayout } from "./sidebarRowLayout";
import type { ProjectInfo, PullRequestInfo } from "./types";

const pr = (state: PullRequestInfo["state"]): PullRequestInfo => ({ number: 42, url: "", state, title: "Billing", isDraft: false });

const card = (key: string, group: BoardGroup): BoardCard =>
  ({ key, group, project: { name: key, root: `/p/${key}` } as ProjectInfo, agent: { key } }) as BoardCard;

const origin = (o: Partial<OriginStatus> = {}): OriginStatus => ({
  branch: "main",
  hasUpstream: true,
  ahead: 0,
  behind: 0,
  base: "",
  baseBehind: 0,
  conflicted: false,
  changes: 0,
  fetched: true,
  ...o,
});

const git = (g: Partial<LaneGit> = {}): LaneGit => ({ pr: null, files: 0, origin: origin(), ...g });

describe("boardLaneOf", () => {
  it("puts an agent that asks or failed in Needs you, whatever its branch holds", () => {
    expect(boardLaneOf("needs-you", git({ pr: pr("MERGED") }), true)).toBe("needs-you");
    expect(boardLaneOf("error", git({ pr: pr("OPEN") }), false)).toBe("needs-you");
  });

  it("keeps an agent at work in Working, even with its pull request open or a conflict", () => {
    expect(boardLaneOf("working", git({ pr: pr("OPEN") }), false)).toBe("working");
    expect(boardLaneOf("working", git({ origin: origin({ conflicted: true }) }), false)).toBe("working");
  });

  it("asks for the user once a finished agent leaves a conflict", () => {
    expect(boardLaneOf("done", git({ files: 2, origin: origin({ conflicted: true }) }), false)).toBe("needs-you");
  });

  it("places a finished agent with a pull request by it, changes or not", () => {
    for (const group of ["done", "seen", "idle"] as const) {
      expect(boardLaneOf(group, git({ pr: pr("OPEN"), files: 3 }), false)).toBe("ship");
      expect(boardLaneOf(group, git({ pr: pr("MERGED") }), false)).toBe("done");
    }
  });

  it("gives a pull request back to the user when shipping it got stuck", () => {
    const stuck = git({ pr: pr("OPEN"), stuck: true });
    expect(boardLaneOf("done", stuck, false)).toBe("needs-you");
    expect(boardLaneOf("working", stuck, false)).toBe("working");
    expect(boardLaneOf("done", git({ pr: pr("MERGED"), stuck: true }), false)).toBe("done");
  });

  it("walks a branch with no pull request from its changes to the user's word", () => {
    expect(boardLaneOf("done", git({ files: 1 }), true)).toBe("review");
    expect(boardLaneOf("done", git({ pr: pr("CLOSED"), files: 1 }), false)).toBe("review");
    expect(boardLaneOf("done", git({ origin: origin({ ahead: 2 }) }), true)).toBe("ship");
    expect(boardLaneOf("done", git(), false)).toBe("ship");
    expect(boardLaneOf("done", git(), true)).toBe("done");
  });

  it("goes by the user's word alone where origin was never checked", () => {
    expect(boardLaneOf("idle", git({ origin: undefined }), false)).toBe("ship");
    expect(boardLaneOf("idle", git({ origin: undefined }), true)).toBe("done");
  });
});

describe("shipStep", () => {
  it("pushes commits origin lacks, pulling first when origin moved on", () => {
    expect(shipStep(origin({ ahead: 1 }))).toBe("push");
    expect(shipStep(origin({ ahead: 1, behind: 3 }))).toBe("pull-push");
    expect(shipStep(origin({ hasUpstream: false, base: "main", branch: "feat" }))).toBe("push");
  });

  it("leaves only the user's word once nothing is left to push", () => {
    expect(shipStep(origin())).toBe("done");
    expect(shipStep(origin({ behind: 4 }))).toBe("done");
    expect(shipStep(origin({ hasUpstream: false, base: "" }))).toBe("done");
    expect(shipStep(origin({ branch: "" }))).toBe("done");
    expect(shipStep(undefined)).toBe("done");
  });
});

describe("canOpenPr", () => {
  it("needs a remote, and takes a branch nobody has looked up yet to have one", () => {
    expect(canOpenPr(origin())).toBe(true);
    expect(canOpenPr(origin({ hasUpstream: false, base: "main", branch: "feat" }))).toBe(true);
    expect(canOpenPr(undefined)).toBe(true);
    expect(canOpenPr(origin({ hasUpstream: false, base: "" }))).toBe(false);
  });
});

describe("boardLanes", () => {
  it("gives every lane in order, each with its cards in the board's order", () => {
    const cards = [
      card("a", "done"),
      card("b", "needs-you"),
      card("c", "seen"),
      card("d", "working"),
      card("e", "idle"),
      card("f", "idle"),
    ];
    const gits: Record<string, LaneGit> = {
      "/p/a": git({ files: 2 }),
      "/p/c": git({ pr: pr("OPEN") }),
      "/p/e": git({ pr: pr("MERGED") }),
    };
    const lanes = boardLanes(
      cards,
      (p) => gits[p.root] ?? git(),
      (c) => c.key === "f",
    );
    expect(lanes.map((l) => [l.lane, l.cards.map((c) => c.key)])).toEqual([
      ["needs-you", ["b"]],
      ["working", ["d"]],
      ["review", ["a"]],
      ["ship", ["c"]],
      ["done", ["e", "f"]],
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

describe("shownCards", () => {
  const waiting = card("waiting", "needs-you");
  const busy = card("busy", "working");
  const alsoBusy = card("also-busy", "working");
  const lanes = boardLanes([busy, waiting, alsoBusy], () => git(), () => false);

  it("goes lane by lane and leaves out a folded lane's cards", () => {
    expect(shownCards(lanes, [], undefined)).toEqual([waiting, busy, alsoBusy]);
    expect(shownCards(lanes, ["working"], undefined)).toEqual([waiting]);
  });

  it("keeps the card whose chat is open, even as it moves into a folded lane", () => {
    expect(shownCards(lanes, ["working"], alsoBusy)).toEqual([waiting, alsoBusy]);
  });
});
