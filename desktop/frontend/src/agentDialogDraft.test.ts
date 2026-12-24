import { describe, expect, it, vi } from "vitest";
import { parseAgentDialog } from "./agentDialog";
import { aboveDraft, putDraftAway, puttingAway } from "./agentDialogDraft";
import { stillAnswers } from "./agentDialogTicks";

const COLS = 100;
const RULE = "─".repeat(COLS);
const HELD = "  Send or clear your message to answer · ctrl+s to stash";
const box = (text: string) => [RULE, `❯ ${text}`, RULE, "  ⏵⏵ accept edits on (shift+tab to cycle)"];

const ask = (mark: string) => [
  "❯ ask me the color",
  RULE,
  "  Ask · Color",
  "",
  "  Which color should the button be?",
  "",
  `  ${mark} 1. Red`,
  "       Warm",
  "    2. Blue",
  "       Calm",
  "    3. Type something else",
  "",
];
const HELD_ASK = [...ask(" "), HELD, ...box("half a thought")];
const FREE_ASK = [...ask("❯"), "  ↑/↓ to navigate · enter to select · esc to cancel"];

const DASHES = "╌".repeat(COLS);
const permission = (mark: string) => [
  RULE,
  " Bash command",
  " Make a note",
  DASHES,
  " touch note.txt",
  DASHES,
  " Do you want to proceed?",
  ` ${mark} 1. Yes`,
  "   2. No",
  "",
];
const HELD_PERMISSION = [...permission(" "), HELD, ...box("half a thought")];
const FREE_PERMISSION = [...permission("❯"), " Esc to cancel · Tab to amend"];

describe("a question over a box that holds text", () => {
  it("is read like the one it becomes once the text is away", () => {
    for (const [held, free] of [[HELD_ASK, FREE_ASK], [HELD_PERMISSION, FREE_PERMISSION]]) {
      const shown = parseAgentDialog(held, COLS)!;
      const now = parseAgentDialog(free, COLS)!;
      expect(shown.question).toBe(now.question);
      expect(shown.options.map((o) => o.label)).toEqual(now.options.map((o) => o.label));
      expect(stillAnswers(now, shown, shown.options[0])).toBe(true);
    }
  });

  it("is told by its hint over the box, wrapped or not", () => {
    expect(aboveDraft(HELD_ASK)).toEqual(ask(" "));
    expect(aboveDraft([...ask(" "), "  Send or clear your message to", "  answer · ctrl+s to stash", ...box("hi")])).toEqual(ask(" "));
    expect(aboveDraft(FREE_ASK)).toBeNull();
    expect(aboveDraft(["⏺ It says:", HELD, "", "✻ Worked for 2s", ...box("")])).toBeNull();
  });
});

describe("putDraftAway", () => {
  it("puts the text away once, however many answers wait for it", async () => {
    let rows = HELD_ASK;
    let drawnAt = Infinity;
    const asks = () => parseAgentDialog(rows, COLS) !== null;
    const press = vi.fn(async () => {
      setTimeout(() => (rows = box("")), 60);
      setTimeout(() => {
        rows = FREE_ASK;
        drawnAt = performance.now();
      }, 200);
    });
    const answers = [1, 2].map(async () => (await putDraftAway("t1", () => rows, asks, press)) && asks());
    expect(puttingAway("t1")).toBe(true);
    expect(await Promise.all(answers)).toEqual([true, true]);
    expect(performance.now() - drawnAt).toBeGreaterThan(250);
    expect(press.mock.calls).toEqual([["\x13"]]);
    expect(puttingAway("t1")).toBe(false);
  });

  it("presses nothing where no text is in the way, and gives up on text that stays", async () => {
    const press = vi.fn(async () => {});
    expect(await putDraftAway("t2", () => FREE_ASK, () => true, press)).toBe(true);
    expect(press).not.toHaveBeenCalled();
    vi.useFakeTimers();
    const stuck = putDraftAway("t2", () => HELD_ASK, () => true, press);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await stuck).toBe(false);
    vi.useRealTimers();
  });
});
