import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog } from "./agentDialog";
import {
  CLAUDE_ASK_FIRST,
  CLAUDE_ASK_LINES,
  CLAUDE_ASK_MANY,
  CLAUDE_ASK_NUMBERED,
  CLAUDE_ASK_ONE,
  CLAUDE_ASK_REVIEW,
  CLAUDE_ASK_SAME_HEADER,
  CLAUDE_ASK_WRAPPED,
  CLAUDE_ASK_WRAPPED_NARROW,
  CLAUDE_ASK_WRAPPED_REVIEW,
} from "./agentDialogAsk.fixtures";
import { tabKeys, withCurrentTab } from "./agentDialogForm";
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
    expect(inputWrites(dialog, box, "blonde")).toEqual(["\x1b[B\x1b[B\x1b[B", "\x15", "\x1b[200~blonde\x1b[201~", "\r"]);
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

  it("reads a description that starts with a number as the option's, not as an option", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_NUMBERED, COLS)!;
    expect(dialog.unnumbered).toBeUndefined();
    expect(dialog.options.map((option) => [option.key, option.label, option.description])).toEqual([
      ["1", "Blue-green", "1. Deploy to green 2. Switch traffic"],
      ["2", "Canary", "2. Send 5% of traffic first"],
      ["3", "Rolling", "Replace pods one at a time"],
      ["4", "Type something.", ""],
    ]);
    const box = dialog.options[3];
    expect(box).toMatchObject({ typed: true, input: true });
    expect(answerKeys(dialog, dialog.options[1])).toBe("2");
  });

  it("finds the last option above a numbered description of its own", () => {
    const lines = [
      "  Merge the branch?",
      "  ❯ 1. Merge",
      "       Keep every commit",
      "    2. Squash",
      "       2. Then push the single commit",
      "",
      "  Enter to select · Esc to cancel",
    ];
    const dialog = parseAgentDialog(lines, COLS)!;
    expect(dialog.question).toBe("Merge the branch?");
    expect(dialog.unnumbered).toBeUndefined();
    expect(dialog.options.map((option) => [option.key, option.label])).toEqual([
      ["1", "Merge"],
      ["2", "Squash"],
    ]);
  });

  describe("a tabs row too wide for the screen", () => {
    const LABELS = ["Database eng", "Hosting prov", "Payment prov", "Analytics to", "Submit"];

    it("reads the tabs it wrapped onto the next row, Submit last", () => {
      const dialog = parseAgentDialog(CLAUDE_ASK_WRAPPED, COLS)!;
      expect(dialog.tabs?.map((tab) => tab.label)).toEqual(LABELS);
      expect(dialog.tabs?.map((tab) => tab.done)).toEqual([true, true, true, false, true]);
      expect(dialog.question).toBe("Which payment provider?");
      expect(dialog.details).toEqual([]);
    });

    it("moves from the review to the tab picked, Submit counted", () => {
      const dialog = parseAgentDialog(CLAUDE_ASK_WRAPPED_REVIEW, COLS)!;
      expect(dialog.tabs?.map((tab) => tab.label)).toEqual(LABELS);
      expect(dialog.tabs?.map((tab) => tab.current)).toEqual([false, false, false, false, true]);
      expect(dialog.details).toEqual([
        "Database eng → MySQL",
        "Hosting prov → Fly",
        "Payment prov → Adyen",
        "Analytics to → Plausible",
      ]);
      expect(tabKeys(dialog.tabs, 1)).toBe("\x1b[D".repeat(3));
    });

    it("joins tabs wrapped over several rows, and finds the current one on any", () => {
      const dialog = parseAgentDialog(CLAUDE_ASK_WRAPPED_NARROW, 39)!;
      expect(dialog.tabs?.map((tab) => tab.label)).toEqual(LABELS);
      expect(dialog.question).toBe("Which database engine?");
      expect(withCurrentTab(dialog.tabs!, " Analytics to ").map((tab) => tab.current)).toEqual([false, false, false, true, false]);
    });
  });

  it("tells apart tabs that share a label by what comes before the highlight", () => {
    const { tabs } = parseAgentDialog(CLAUDE_ASK_SAME_HEADER, COLS)!;
    const second = withCurrentTab(tabs!, " Choice ", "  Ask  Choice ✔  ");
    expect(second.map((tab) => tab.current)).toEqual([false, true, false]);
    expect(tabKeys(second, 0)).toBe("\x1b[D");
    expect(withCurrentTab(tabs!, " Choice ✔ ", "  Ask ").map((tab) => tab.current)).toEqual([true, false, false]);
  });

  const asked = (labels: string[], hint = "enter to select") => [
    "─".repeat(COLS),
    "  Ask · Pick",
    "",
    "  Which one?",
    ...labels.flatMap((label, i) => [`  ${i ? " " : "❯"} ${i + 1}. ${label}`, "       What it means"]),
    `    ${labels.length + 1}. Type something else`,
    "",
    `  ↑/↓ to navigate · ${hint} · esc to cancel`,
  ];
  const labels = (rows: string[]) => parseAgentDialog(rows, COLS)!.options.map((option) => option.label);

  it("keeps an answer's own ending, which only looks like a key hint or a tick", () => {
    expect(labels(asked(["Close (Esc)", "Close (Q)", "Close ✔"])).slice(0, 3)).toEqual(["Close (Esc)", "Close (Q)", "Close ✔"]);
  });

  it("takes a box for one only where every answer has it", () => {
    const dialog = parseAgentDialog(asked(["[x] Both", "Neither"]), COLS)!;
    expect(dialog.options[0]).toMatchObject({ label: "[x] Both" });
    expect(dialog.options[0].checked).toBeUndefined();
  });

  it("takes only the last for a text box, whatever the answers above are called", () => {
    const dialog = parseAgentDialog(asked(["Type something", "Chat about this"]), COLS)!;
    expect(dialog.options.map((option) => [option.label, !!option.input, !!option.chat])).toEqual([
      ["Type something", false, false],
      ["Chat about this", false, false],
      ["Type something.", true, false],
    ]);
    expect(answerKeys(dialog, dialog.options[0])).toBe("1");
  });

  it("asks its own question when the first answer is called Submit answers", () => {
    const dialog = parseAgentDialog(asked(["Submit answers", "Cancel"]), COLS)!;
    expect(dialog.question).toBe("Which one?");
    expect(dialog.options.map((option) => [option.label, !!option.input])).toEqual([
      ["Submit answers", false],
      ["Cancel", false],
      ["Type something.", true],
    ]);
  });
});
