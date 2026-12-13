// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

const mounts: string[] = [];
vi.mock("./BoardCard", () => ({
  BoardCard: ({ card, lane }: { card: { key: string }; lane: string }) => {
    useEffect(() => {
      mounts.push(card.key);
    }, [card.key]);
    return <article data-lane={lane}>{card.key}</article>;
  },
}));

import type { BoardLane, LaneCards } from "../../boardLanes";
import type { CardView } from "../../boardCardLayout";
import type { BoardCard as Card } from "../../boardModel";
import { BoardLanes } from "./BoardLanes";

const card = { key: "api:1", project: { name: "api" } } as unknown as Card;
const lanesWith = (at: BoardLane): LaneCards[] =>
  (["needs-you", "working", "review", "pr", "merged"] as const).map((lane) => ({ lane, cards: lane === at ? [card] : [] }));

describe("BoardLanes", () => {
  it("keeps a card that moves lane the same card, so its chat doesn't start over", () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement("div");
    const root = createRoot(host);
    const show = (lane: BoardLane) =>
      act(() =>
        root.render(<BoardLanes lanes={lanesWith(lane)} labelOf={(p) => p.name} view={{} as CardView} scroller={null} />),
      );
    show("working");
    show("needs-you");
    show("review");
    expect(host.querySelector("article")?.dataset.lane).toBe("review");
    expect(mounts).toEqual(["api:1"]);
    act(() => root.unmount());
  });
});
