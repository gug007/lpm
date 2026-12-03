import { describe, expect, it } from "vitest";
import { parseAgentDialog } from "../../agentDialog";
import { strip } from "../ansi";
import { askKey, type AgentAsk, type Asking } from "./ask";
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

const asking = (selected = 0): Asking => ({ ask: ASK, selected, item: "demo-1" });
const ctx = (cols: number) => ({ cols, cwd: "~", project: "saas-app", model: "Fable 5", sessionId: "s", palette: palette() });
const screen = (cols: number, selected = 0) => claudeAsk.dialog(asking(selected), ctx(cols)).map(strip);

describe("Claude's question in the demo", () => {
  it("reads as the dialog the Conversation view answers", () => {
    expect(parseAgentDialog(["", ...screen(100)], 100)).toEqual({
      question: ASK.question,
      details: [],
      options: [
        { key: "1", label: "Patch them (Recommended)", description: "Fix all three, then run the tests", selected: true, typed: false },
        { key: "2", label: "Walk me through them", description: "Say what each one blocks before changing anything", selected: false, typed: false },
        { key: "3", label: "Type something.", description: "", selected: false, typed: true },
        { key: "4", label: "Chat about this", description: "", selected: false, typed: true },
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
    expect(askKey(asking(), { name: "text", text: "4" })).toEqual({ picked: null });
    expect(askKey(asking(), { name: "text", text: "5" })).toBeNull();
    expect(askKey(asking(1), { name: "enter" })).toEqual({ picked: ASK.options[1] });
    expect(askKey(asking(), { name: "up" })).toEqual({ selected: 0 });
    expect(askKey(asking(3), { name: "down" })).toEqual({ selected: 3 });
    expect(askKey(asking(), { name: "escape" })).toEqual({ picked: null });
  });
});
