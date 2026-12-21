import { describe, expect, it } from "vitest";
import type { AgentDialog } from "./agentDialog";
import { stillAnswers } from "./agentDialogTicks";

const boxes = (ticks: boolean[], extra: Partial<AgentDialog> = {}): AgentDialog => ({
  question: "Which pages?",
  details: [],
  options: ["Home", "Cart", "Product"].map((label, i) => ({
    key: String(i + 1),
    label,
    description: "",
    selected: i === 0,
    typed: false,
    checked: ticks[i],
  })),
  ...extra,
});
const tabs = (done: boolean, current = 1) =>
  ["Color", "Pages", "Submit"].map((label, i) => ({ label, done: i === 1 ? done : i === 2, current: i === current }));

describe("ticks made one after another", () => {
  const shown = boxes([false, false, false]);

  it("still land when the box before them was ticked since", () => {
    expect(stillAnswers(boxes([true, false, false]), shown, shown.options[1])).toBe(true);
    expect(stillAnswers(boxes([true, true, false]), shown)).toBe(true);
  });

  it("don't undo a tick the card hasn't shown yet", () => {
    expect(stillAnswers(boxes([true, false, false]), shown, shown.options[0])).toBe(false);
  });

  it("still land in a form, which ticks off the question with its first box", () => {
    const form = boxes([false, false, false], { tabs: tabs(false) });
    expect(stillAnswers(boxes([true, false, false], { tabs: tabs(true) }), form, form.options[1])).toBe(true);
    expect(stillAnswers(boxes([false, false, false], { tabs: tabs(false, 0) }), form, form.options[1])).toBe(false);
  });

  it("never answer another question", () => {
    const other = boxes([false, false, false], { question: "Which sizes?" });
    expect(stillAnswers(other, shown, shown.options[1])).toBe(false);
  });
});
