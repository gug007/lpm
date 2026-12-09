import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog, sameDialog } from "./agentDialog";
import { CLAUDE_ASK_PARAGRAPHS, CLAUDE_ASK_PREVIEW } from "./agentDialog.fixtures";
import { formWrites, readTabs, tabKeys, withCurrentTab } from "./agentDialogForm";
import {
  CLAUDE_FORM_ANSWERED,
  CLAUDE_FORM_MANY,
  CLAUDE_FORM_PREVIEW,
  CLAUDE_FORM_REVIEW,
} from "./agentDialogForm.fixtures";

const COLS = 100;
const LABELS = ["Layout", "Channels", "Retention", "Submit"];

describe("a question form", () => {
  it("reads its tabs, the preview beside the options and the note under it", () => {
    const dialog = parseAgentDialog(CLAUDE_FORM_PREVIEW, COLS)!;
    expect(dialog.question).toBe("Where should the channel list go?");
    expect(dialog.tabs?.map((tab) => tab.label)).toEqual(LABELS);
    expect(dialog.tabs?.every((tab) => tab.done && !tab.current)).toBe(true);
    expect(dialog.previews).toBe(true);
    expect(dialog.preview).toEqual(["[#gen] [#dev] [#random]", "", " messages..."]);
    expect(dialog.note).toBe("keep it compact");
    expect(dialog.options.map(({ label, selected, chosen }) => ({ label, selected, chosen }))).toEqual([
      { label: "Left sidebar", selected: false, chosen: undefined },
      { label: "Tabs along the top", selected: true, chosen: true },
      { label: "Behind a menu", selected: false, chosen: undefined },
      { label: "Chat about this", selected: false, chosen: undefined },
    ]);
  });

  it("reads a preview's empty note as none written", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_PREVIEW, COLS)!;
    expect(dialog.note).toBe("");
    expect(dialog.preview?.[0]).toBe("+----------------------------+");
    expect(dialog.tabs).toBeUndefined();
  });

  it("marks the answer a question already has, and takes no note without a preview", () => {
    const dialog = parseAgentDialog(CLAUDE_FORM_ANSWERED, COLS)!;
    expect(dialog.question).toBe("How long do we keep messages?");
    expect(dialog.options.find((option) => option.chosen)?.label).toBe("1 year");
    expect(dialog.note).toBeUndefined();
    expect(dialog.preview).toBeUndefined();
  });

  it("reads the review before Submit as the answers given, on the Submit tab", () => {
    const dialog = parseAgentDialog(CLAUDE_FORM_REVIEW, COLS)!;
    expect(dialog.question).toBe("Review your answers");
    expect(dialog.details).toEqual([
      "Where should the channel list go? → Tabs along the top",
      "Which channels come first? → Busiest",
      "How long do we keep messages? → 1 year",
    ]);
    expect(dialog.tabs?.map((tab) => tab.current)).toEqual([false, false, false, true]);
    expect(dialog.options.map((option) => option.label)).toEqual(["Submit answers", "Cancel"]);
  });

  it("reads a pick-many question in a form, with its way on", () => {
    const dialog = parseAgentDialog(CLAUDE_FORM_MANY, COLS)!;
    expect(dialog.tabs?.map((tab) => tab.done)).toEqual([false, false, false, true]);
    expect(dialog.submit).toMatchObject({ label: "Next", selected: false });
    expect(dialog.options.slice(0, 2).map((option) => option.checked)).toEqual([false, false]);
  });

  // Claude Code 2.1.340: on a form of several questions Tab goes straight on to
  // the next one, so an Enter after it would answer that question unasked.
  it("answers Next on a pick-many question of several with Tab alone", () => {
    const dialog = parseAgentDialog(CLAUDE_FORM_MANY, COLS)!;
    expect(answerKeys(dialog, dialog.submit!)).toBe("\t");
  });

  it("leaves a single question's lone tab out", () => {
    expect(parseAgentDialog(CLAUDE_ASK_PARAGRAPHS, 70)!.tabs).toBeUndefined();
  });
});

describe("its tabs", () => {
  it("reads every tab's label and whether it is answered", () => {
    expect(readTabs("←  ☒ Colors  ☐ Size large  ✔ Submit  →")).toEqual([
      { label: "Colors", done: true, current: false },
      { label: "Size large", done: false, current: false },
      { label: "Submit", done: true, current: false },
    ]);
  });

  it("marks the tab drawn highlighted, and nothing for text no tab has", () => {
    const tabs = readTabs("←  ☐ Layout  ☐ Channels  ✔ Submit  →");
    expect(withCurrentTab(tabs, " ☐ Channels ").map((tab) => tab.current)).toEqual([false, true, false]);
    expect(withCurrentTab(tabs, "")).toBe(tabs);
    expect(withCurrentTab(tabs, "Other")).toBe(tabs);
  });

  it("tells a form on another tab from the same question", () => {
    const shown = parseAgentDialog(CLAUDE_FORM_PREVIEW, COLS)!;
    const moved = { ...shown, tabs: withCurrentTab(shown.tabs!, " ☒ Channels ") };
    expect(sameDialog(shown, moved)).toBe(false);
    expect(sameDialog(moved, { ...moved })).toBe(true);
  });
});

describe("its keys", () => {
  const tabs = withCurrentTab(readTabs("←  ☐ A  ☐ B  ☐ C  ✔ Submit  →"), " ☐ B ");

  it("moves to a tab with the arrows from the one on screen", () => {
    expect(tabKeys(tabs, 3)).toBe("\x1b[C\x1b[C");
    expect(tabKeys(tabs, 0)).toBe("\x1b[D");
    expect(tabKeys(tabs, 1)).toBe("");
    expect(tabKeys(readTabs("☐ A  ☐ B"), 1)).toBe("");
  });

  it("types each action's keys", () => {
    expect(formWrites({ tabs }, { kind: "tab", to: 2 })).toEqual(["\x1b[C"]);
    expect(formWrites({ tabs }, { kind: "tab", to: 1 })).toEqual([]);
    expect(formWrites({ tabs }, { kind: "step", by: 1 })).toEqual(["\t"]);
    expect(formWrites({ tabs }, { kind: "step", by: -1 })).toEqual(["\x1b[D"]);
    expect(formWrites({ tabs }, { kind: "move", by: 1 })).toEqual(["\x1b[B"]);
    expect(formWrites({ tabs }, { kind: "cancel" })).toEqual(["\x1b"]);
  });

  // The box takes ← → and Tab as its own: the form stayed on its question.
  it("leaves the box of an answer in your own words before going to another question", () => {
    const options = [
      { selected: false },
      { selected: true, input: true },
    ];
    expect(formWrites({ tabs, options }, { kind: "tab", to: 2 })).toEqual(["\x1b[A", "\x1b[C"]);
    expect(formWrites({ tabs, options }, { kind: "step", by: 1 })).toEqual(["\x1b[A", "\t"]);
    expect(formWrites({ tabs, options }, { kind: "step", by: -1 })).toEqual(["\x1b[A", "\x1b[D"]);
    expect(formWrites({ tabs, options }, { kind: "move", by: -1 })).toEqual(["\x1b[A"]);
    expect(formWrites({ tabs, options: [{ selected: true }] }, { kind: "step", by: 1 })).toEqual(["\t"]);
  });

  it("writes a note by opening it, clearing it, typing it on one line and closing it", () => {
    expect(formWrites({}, { kind: "note", text: " keep it\ncompact " })).toEqual(["n", "\x15", "keep it compact\x1b"]);
    expect(formWrites({}, { kind: "note", text: "  " })).toEqual(["n", "\x15\x1b"]);
  });
});
