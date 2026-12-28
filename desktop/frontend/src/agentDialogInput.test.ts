import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog, sameDialog } from "./agentDialog";
import { formWrites } from "./agentDialogForm";
import { inputWrites } from "./agentDialogInput";

const COLS = 80;
const RULE = "─".repeat(80);
const UP = "\x1b[A";
const DOWN = "\x1b[B";
const PASTE = (text: string) => `\x1b[200~${text}\x1b[201~`;

const CITY = (third: string, marked: 1 | 3 = 1) => [
  RULE,
  " ☐ Launch city",
  "",
  "Which city first?",
  "",
  `${marked === 1 ? "❯" : " "} 1. Berlin`,
  "     Start with Berlin.",
  "  2. Paris",
  "     Start with Paris.",
  `${marked === 3 ? "❯" : " "} 3. ${third}`,
  RULE,
  "  4. Chat about this",
  "",
  "Enter to select · ↑/↓ to navigate · Esc to cancel",
];

const EXTRAS = [
  "←  ☐ Extras  ✔ Submit  →",
  "",
  "Which extras?",
  "",
  "  1. [ ] Gift wrap",
  "         Wrap the order in gift paper.",
  "  2. [ ] Card",
  "         Include a greeting card.",
  "❯ 3. [✔] Bow tie",
  "     Submit",
  RULE,
  "  4. Chat about this",
  "",
  "Enter to select · ↑/↓ to navigate · ctrl+g to edit in Vim · Esc to cancel",
];

const PLAN = (third: string) => [
  "   1. Overwrite notes.txt in the project root with one line: hello.",
  "  ──────────────────────────────────────────────────────────────────────────",
  "   Would you like to proceed?",
  "     1. Yes, and use auto mode",
  "     2. Yes, manually approve edits",
  `   ❯ 3. ${third}`,
  "        shift+tab to approve with this feedback",
  "",
  "   ctrl+g to edit in Vim · …pillow-of-506eefa9.md",
];

const BANNER = (chat: boolean) => [
  RULE,
  " ☐ Banner",
  "",
  "Which banner style?",
  "",
  "  1. Bold                         ┌────────────────────────────┐",
  "❯ 2. Calm                         │ ~  Seasonal Collection  ~  │",
  "                                  └────────────────────────────┘",
  "",
  "                                  Notes: press n to add notes",
  "",
  RULE,
  `${chat ? "❯" : " "} Chat about this`,
  "",
  "Enter to select · ↑/↓ to navigate · n to add notes · Esc to cancel",
];

describe("a dialog's text box", () => {
  it("is read with its placeholder, holding nothing", () => {
    const dialog = parseAgentDialog(CITY("Type something."), COLS)!;
    expect(dialog.options[2]).toMatchObject({ label: "Type something.", input: true, text: "", typed: true });
    expect(dialog.options[3]).toMatchObject({ label: "Chat about this", chat: true, typed: true });
    expect(dialog.options[3].input).toBeUndefined();
  });

  it("is still known once typed in, by the row over Chat about this, and holds the text", () => {
    const empty = parseAgentDialog(CITY("Type something.", 3), COLS)!;
    const typed = parseAgentDialog(CITY("Лиссабон", 3), COLS)!;
    expect(typed.options[2]).toMatchObject({ label: "Type something.", input: true, text: "Лиссабон", selected: true });
    expect(sameDialog(empty, typed)).toBe(true);
  });

  it("is known in a pick-many question, ticked by its text", () => {
    const dialog = parseAgentDialog(EXTRAS, COLS)!;
    expect(dialog.options[2]).toMatchObject({ label: "Type something.", input: true, text: "Bow tie", checked: true });
    expect(dialog.options[0].input).toBeUndefined();
  });

  it("is a plan's feedback, by the Shift+Tab hint under it, whatever it holds", () => {
    const empty = parseAgentDialog(PLAN("Tell Claude what to change"), COLS)!;
    const typed = parseAgentDialog(PLAN("Say hi instead"), COLS)!;
    expect(empty.options[2]).toMatchObject({ label: "Tell Claude what to change", input: true, text: "", approves: true });
    expect(typed.options[2]).toMatchObject({ label: "Tell Claude what to change", text: "Say hi instead", approves: true });
    expect(empty.options[0].input).toBeUndefined();
  });

  it("leaves a plain last option alone", () => {
    const lines = ["Do you want to proceed?", "❯ 1. Yes", "  2. No", "", "Esc to cancel"];
    expect(parseAgentDialog(lines, COLS)!.options.some((option) => option.input || option.chat)).toBe(false);
  });
});

describe("a preview's Chat about this", () => {
  it("is read after the options, without a number of its own", () => {
    const dialog = parseAgentDialog(BANNER(false), COLS)!;
    expect(dialog.options.map((o) => [o.key, o.label, o.selected])).toEqual([
      ["1", "Bold", false],
      ["2", "Calm", true],
      ["3", "Chat about this", false],
    ]);
    expect(dialog.options[2]).toMatchObject({ chat: true, unnumbered: true });
    expect(answerKeys(dialog, dialog.options[2])).toBe(`${DOWN}\r`);
    expect(answerKeys(dialog, dialog.options[0])).toBe("1\r");
  });

  it("is read under the rule that names a named session, too", () => {
    const dialog = parseAgentDialog([...BANNER(false), `${"─".repeat(60)} banner-test ─`], COLS)!;
    expect(dialog.options.map((o) => o.label)).toEqual(["Bold", "Calm", "Chat about this"]);
    expect(dialog.options[2].chat).toBe(true);
  });

  it("keeps the dialog when highlighted, and the arrows lead back from it", () => {
    const dialog = parseAgentDialog(BANNER(true), COLS)!;
    expect(dialog.options.map((o) => o.selected)).toEqual([false, false, true]);
    expect(dialog.preview).toEqual(["~  Seasonal Collection  ~"]);
    expect(answerKeys(dialog, dialog.options[0])).toBe(`${UP}${UP}\r`);
    expect(answerKeys(dialog, dialog.options[2])).toBe("\r");
  });
});

describe("answering from a pick-many question's Submit", () => {
  const onSubmit = () => {
    const dialog = parseAgentDialog(EXTRAS, COLS)!;
    const options = dialog.options.map((option) => ({ ...option, selected: false }));
    return { ...dialog, options, submit: { ...dialog.submit!, selected: true } };
  };

  it("goes to the choice with the arrows, as a number does nothing there", () => {
    const dialog = onSubmit();
    expect(answerKeys(dialog, dialog.options[0])).toBe(`${UP}${UP}${UP}\r`);
    expect(answerKeys(dialog, dialog.options[1])).toBe(`${UP}${UP}\r`);
    expect(answerKeys(dialog, dialog.options[2])).toBe(UP);
    expect(answerKeys(dialog, dialog.submit)).toBe("\r");
  });

  it("goes up past the box for one's own words before going to another question", () => {
    const tabs = ["Extras", "Size", "Submit"].map((label, i) => ({ label, done: false, current: i === 0 }));
    const dialog = { ...onSubmit(), tabs };
    expect(formWrites(dialog, { kind: "tab", to: 1 })).toEqual([`${UP}${UP}`, "\x1b[C"]);
    expect(formWrites(dialog, { kind: "step", by: 1 })).toEqual([`${UP}${UP}`, "\t"]);
    const listed = { ...dialog, options: dialog.options.filter((option) => !option.input) };
    expect(formWrites(listed, { kind: "tab", to: 1 })).toEqual([UP, "\x1b[C"]);
  });
});

describe("answering from a text box", () => {
  it("moves off it with the arrows, where a number would be typed", () => {
    const dialog = parseAgentDialog(CITY("Lisb", 3), COLS)!;
    expect(answerKeys(dialog, dialog.options[0])).toBe(`${UP}${UP}\r`);
    expect(answerKeys(dialog, dialog.options[3])).toBe(`${DOWN}\r`);
    const many = parseAgentDialog(EXTRAS, COLS)!;
    expect(answerKeys(many, many.options[0])).toBe(`${UP}${UP}\r`);
    expect(answerKeys(many, many.submit!)).toBe(`${DOWN}\r`);
    expect(answerKeys(many, many.options[3])).toBe(`${DOWN}${DOWN}\r`);
  });

  it("only moves into the box when it is picked", () => {
    const dialog = parseAgentDialog(CITY("Lisb"), COLS)!;
    expect(answerKeys(dialog, dialog.options[2])).toBe(`${DOWN}${DOWN}`);
    expect(answerKeys(dialog, dialog.options[1])).toBe("2");
  });

  it("writes the answer in: to the box, cleared, its lines in one paste, then Enter", () => {
    const dialog = parseAgentDialog(CITY("Lisb"), COLS)!;
    expect(inputWrites(dialog, dialog.options[2], " Lisbon,\r\n\n then  Porto\x1b ")).toEqual([
      `${DOWN}${DOWN}`,
      "\x15",
      PASTE("Lisbon,\rthen Porto"),
      "\r",
    ]);
    const there = parseAgentDialog(CITY("Type something.", 3), COLS)!;
    expect(inputWrites(there, there.options[2], " Lisbon\n")).toEqual(["\x15", PASTE("Lisbon"), "\r"]);
    expect(inputWrites(there, there.options[2], "C:\\work\\")).toEqual(["\x15", PASTE("C:\\work\\ "), "\r"]);
  });

  it("types a picture's path, which goes as the picture when it's pasted", () => {
    const dialog = parseAgentDialog(CITY("Type something.", 3), COLS)!;
    expect(inputWrites(dialog, dialog.options[2], "/tmp/drop one.png")).toEqual(["\x15", "/tmp/drop one.png", "\r"]);
    expect(inputWrites(dialog, dialog.options[2], " '/tmp/drop one.png' ")).toEqual(["\x15", "'/tmp/drop one.png'", "\r"]);
    expect(inputWrites(dialog, dialog.options[2], "like /tmp/drop.png")).toEqual(["\x15", PASTE("like /tmp/drop.png"), "\r"]);
  });

  it("empties a box of many rows a few keys at a time, as a longer run would be pasted", () => {
    const held = parseAgentDialog(CITY(Array.from({ length: 12 }, (_, i) => `w${i}`).join(" ")), COLS)!;
    const writes = inputWrites(held, held.options[2], "Lisbon");
    expect(writes.slice(1, -2).map((keys) => keys.length)).toEqual([16, 9]);
    expect(writes.slice(1, -2).join("")).toBe("\x15".repeat(25));
  });

  it("ticks a pick-many box without Enter, and approves a plan with Shift+Tab", () => {
    const many = parseAgentDialog(EXTRAS, COLS)!;
    expect(inputWrites(many, many.options[2], "Bow tie and card")).toEqual(["\x15".repeat(3), PASTE("Bow tie and card")]);
    const plan = parseAgentDialog(PLAN("Tell Claude what to change"), COLS)!;
    expect(inputWrites(plan, plan.options[2], "Say hi", true)).toEqual(["\x15", PASTE("Say hi"), "\x1b[Z"]);
    expect(inputWrites(plan, plan.options[2], "Say hi")).toEqual(["\x15", PASTE("Say hi"), "\r"]);
  });
});
