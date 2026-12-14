// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { BoardCard } from "../boardModel";
import { doneIn, useBoardDone } from "./boardDone";

const card = (key: string, since: number | null) => ({ key, agent: { since } }) as unknown as BoardCard;

beforeEach(() => {
  localStorage.clear();
  useBoardDone.setState({ marks: {} });
});

describe("boardDone", () => {
  it("keeps a card done until its agent starts another turn", () => {
    useBoardDone.setState({ marks: { a: 2000 } });
    const marks = useBoardDone.getState().marks;
    expect(doneIn(marks, card("a", 1000))).toBe(true);
    expect(doneIn(marks, card("a", null))).toBe(true);
    expect(doneIn(marks, card("a", 3000))).toBe(false);
    expect(doneIn(marks, card("b", 1000))).toBe(false);
  });

  it("keeps the marks between launches, the newest when there are too many", () => {
    useBoardDone.setState({ marks: Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`old${i}`, i])) });
    useBoardDone.getState().markDone("new");
    const saved = JSON.parse(localStorage.getItem("lpm-board-done") ?? "{}");
    expect(Object.keys(saved)).toHaveLength(200);
    expect(saved.new).toBeTypeOf("number");
    expect(saved.old0).toBeUndefined();
    useBoardDone.getState().unmarkDone("new");
    expect(JSON.parse(localStorage.getItem("lpm-board-done") ?? "{}").new).toBeUndefined();
  });
});
