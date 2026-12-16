import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog } from "./agentDialog";
import {
  CLAUDE_ASK_FIRST,
  CLAUDE_ASK_LINES,
  CLAUDE_ASK_MANY,
  CLAUDE_ASK_ONE,
  CLAUDE_ASK_REVIEW,
} from "./agentDialogAsk.fixtures";
import { withCurrentTab } from "./agentDialogForm";
import { inputWrites } from "./agentDialogInput";

const COLS = 80;

describe("Claude Code's questions under the Ask tabs", () => {
  it("reads the tabs apart from the question", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_FIRST, COLS)!;
    expect(dialog.question).toBe("Which roast?");
    expect(dialog.details).toEqual([]);
    expect(dialog.tabs).toEqual([
      { label: "Roast", done: false, current: false },
      { label: "Add-ons", done: false, current: false },
      { label: "Submit", done: true, current: false },
    ]);
  });

  it("knows an answered question's tab by the cells drawn highlighted", () => {
    const { tabs } = parseAgentDialog(CLAUDE_ASK_MANY, COLS)!;
    expect(tabs?.map((tab) => tab.done)).toEqual([true, true, true]);
    expect(withCurrentTab(tabs!, " Add-ons ✔ ").map((tab) => tab.current)).toEqual([false, true, false]);
  });

  it("takes the last option as the box for an answer of one's own", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_FIRST, COLS)!;
    const box = dialog.options[3];
    expect(box).toMatchObject({ label: "Type something.", typed: true, input: true, text: "" });
    expect(dialog.options.filter((option) => option.input)).toHaveLength(1);
    expect(inputWrites(dialog, box, "blonde")).toEqual(["\x1b[B\x1b[B\x1b[B", "\x15", "blonde", "\r"]);
  });

  it("finds a pick-many question's way on under its boxes", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_MANY, COLS)!;
    expect(dialog.submit).toMatchObject({ label: "Next", selected: true });
    expect(answerKeys(dialog, dialog.submit!)).toBe("\r");
    expect(dialog.options.map((option) => option.checked)).toEqual([true, false, true]);
    expect(dialog.options[2]).toMatchObject({ label: "Type something.", input: true, text: "oat" });
  });

  it("reads the review before Submit, with no box among its options", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_REVIEW, COLS)!;
    expect(dialog.question).toBe("Review your answers");
    expect(dialog.details).toEqual(["Opening hours → Not answered", "Add-ons → Milk, oat"]);
    expect(dialog.tabs?.map((tab) => tab.current)).toEqual([false, false, true]);
    expect(dialog.options.map(({ label, typed }) => ({ label, typed }))).toEqual([
      { label: "Submit answers", typed: false },
      { label: "Cancel", typed: false },
    ]);
  });

  it("reads a question on its own without tabs, and the whole of a long answer", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_ONE, COLS)!;
    expect(dialog.question).toBe("Which brew method should the cafe use for the morning rush?");
    expect(dialog.details).toEqual([]);
    expect(dialog.tabs).toBeUndefined();
    expect(dialog.options[2]).toMatchObject({
      description: "",
      text: "cold brew concentrate that we make the evening before and then dilute in the morning for speed",
    });
  });

  it("keeps the lines of a list and of code, and joins only the rows the CLI wrapped", () => {
    expect(parseAgentDialog(CLAUDE_ASK_LINES, 128)!.question.split("\n")).toEqual([
      "I looked at how the totals are worked out, and there are a few things that do not add up, so here is the part of the code that I think is wrong and what I would do about it:",
      "```js",
      "function total(cart) {",
      "  for (const line of cart) {",
      "    sum += line.price;",
      "  }",
      "  return sum;",
      "}",
      "```",
      "1. Round once, at the very end, so that the price on the page always matches the price on the receipt and the card",
      "2. Leave it",
      "Which one do you want?",
    ]);
  });

  it("still reads a question whose box holds many rows", () => {
    const long = Array.from({ length: 8 }, () => "       and more of it, going on and on over the row and the next one after");
    const at = CLAUDE_ASK_ONE.length - 2;
    const dialog = parseAgentDialog([...CLAUDE_ASK_ONE.slice(0, at), ...long, ...CLAUDE_ASK_ONE.slice(at)], COLS);
    expect(dialog?.options).toHaveLength(3);
  });
});
