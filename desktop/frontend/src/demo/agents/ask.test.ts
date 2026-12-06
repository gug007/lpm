import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog } from "../../agentDialog";
import { inputWrites } from "../../agentDialogInput";
import { strip } from "../ansi";
import { answerAsk, askKey, type AgentAsk, type AskAnswer, type Asking } from "./ask";
import { createKeyReader } from "./keys";
import { claudeAsk } from "./look-claude-ask";
import { palette } from "./theme";

const ASK: AgentAsk = {
  header: "TODOs",
  question: "Found 3 TODOs in the billing module. How should I handle them?",
  said: "",
  options: [
    { label: "Patch them (Recommended)", description: "Fix all three, then run the tests", steps: [] },
    { label: "Walk me through them", description: "Say what each one blocks before changing anything", steps: [] },
  ],
};

const asking = (selected = 0, typing = ""): Asking => ({ ask: ASK, selected, typing, item: "demo-1" });
const ctx = (cols: number) => ({ cols, cwd: "~", project: "saas-app", model: "Fable 5", sessionId: "s", palette: palette() });
const screen = (cols: number, selected = 0, typing = "") =>
  claudeAsk.dialog(asking(selected, typing), ctx(cols)).map(strip);

// What the card's writes do to the question, key by key, as the demo reads them.
function typeInto(start: Asking, writes: string[]): AskAnswer | null {
  const read = createKeyReader();
  let answered: AskAnswer | null = null;
  for (const key of writes.flatMap((write) => read(write))) answered ??= answerAsk("s", start, key);
  return answered;
}

describe("Claude's question in the demo", () => {
  it("reads as the dialog the Conversation view answers", () => {
    expect(parseAgentDialog(["", ...screen(100)], 100)).toEqual({
      question: ASK.question,
      details: [],
      options: [
        { key: "1", label: "Patch them (Recommended)", description: "Fix all three, then run the tests", selected: true, typed: false },
        { key: "2", label: "Walk me through them", description: "Say what each one blocks before changing anything", selected: false, typed: false },
        { key: "3", label: "Type something.", description: "", selected: false, typed: true, input: true, text: "" },
        { key: "4", label: "Chat about this", description: "", selected: false, typed: true, chat: true },
      ],
    });
  });

  it("still reads when a narrow screen wraps the question", () => {
    const dialog = parseAgentDialog(screen(40, 1), 40);
    expect(dialog?.question).toBe(ASK.question);
    expect(dialog?.options.find((option) => option.selected)?.key).toBe("2");
  });

  it("answers on a number or Enter, moves on the arrows, and declines on Esc", () => {
    expect(askKey(asking(), { name: "text", text: "2" })).toEqual({ picked: ASK.options[1] });
    expect(askKey(asking(), { name: "text", text: "3" })).toEqual({ selected: 2 });
    expect(askKey(asking(), { name: "text", text: "4" })).toEqual({ picked: null, chat: true });
    expect(askKey(asking(), { name: "text", text: "5" })).toBeNull();
    expect(askKey(asking(1), { name: "enter" })).toEqual({ picked: ASK.options[1] });
    expect(askKey(asking(), { name: "up" })).toEqual({ selected: 0 });
    expect(askKey(asking(3), { name: "down" })).toEqual({ selected: 3 });
    expect(askKey(asking(), { name: "escape" })).toEqual({ picked: null });
  });

  it("writes an answer of your own in its box, and sends it once it holds some", () => {
    expect(askKey(asking(2), { name: "text", text: "Lis" })).toEqual({ typing: "Lis" });
    expect(askKey(asking(2, "Lisb"), { name: "text", text: "1" })).toEqual({ typing: "Lisb1" });
    expect(askKey(asking(2, "Lisb"), { name: "backspace" })).toEqual({ typing: "Lis" });
    expect(askKey(asking(2, "Lisb"), { name: "killStart" })).toEqual({ typing: "" });
    expect(askKey(asking(2), { name: "enter" })).toBeNull();
    expect(askKey(asking(2, "Lisbon"), { name: "enter" })).toEqual({ picked: null, own: "Lisbon" });
    expect(askKey(asking(0, "Lisbon"), { name: "text", text: "3" })).toEqual({ picked: null, own: "Lisbon" });
  });

  it("shows what's written in the box, where the card reads it", () => {
    const dialog = parseAgentDialog(screen(100, 2, "Lisbon"), 100)!;
    expect(dialog.options[2]).toMatchObject({ label: "Type something.", input: true, text: "Lisbon", selected: true });
  });

  it("takes the card's own answer and its Chat about this", () => {
    const dialog = parseAgentDialog(screen(100), 100)!;
    expect(typeInto(asking(), inputWrites(dialog, dialog.options[2], "Lisbon"))).toEqual({ picked: null, label: "Lisbon" });
    expect(typeInto(asking(), [answerKeys(dialog, dialog.options[3])])).toEqual({ picked: null, label: null });
  });
});
