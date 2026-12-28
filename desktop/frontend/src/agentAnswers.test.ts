// @vitest-environment happy-dom
// Screens Claude Code 2.1.358 drew, and what each says. Read by the Mac for phones
// too (agent_dialog_answers_tests.rs).
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { Terminal } from "@xterm/xterm";
import { describe, expect, it } from "vitest";
import captures from "./agentAnswers.captures.json";
import { screenDialog } from "./components/terminal/screenDialog";

async function read(screen: string[], cols: number) {
  const term = new Terminal({ cols, rows: 45, allowProposedApi: true });
  term.loadAddon(new Unicode11Addon());
  term.unicode.activeVersion = "11";
  await new Promise<void>((done) => term.write(screen.join("\r\n"), done));
  const dialog = screenDialog(term);
  term.dispose();
  return dialog;
}

describe("what the answers on Claude's screens say", () => {
  for (const { name, cols, screen, question, options, fields } of captures) {
    it(name, async () => {
      const dialog = await read(screen, cols);
      if (fields) {
        const filled = dialog?.mcpForm?.fields.filter((field) => field.value || field.description);
        expect(filled?.map(({ label, value, description }) => ({ label, value, ...(description && { description }) }))).toEqual(fields);
        return;
      }
      expect(dialog?.question).toBe(question);
      const said = dialog?.options.map(({ label, description, text, chosen }) => ({
        label,
        ...(description && { description }),
        ...(text && { text }),
        ...(chosen && { chosen }),
      }));
      expect(said).toEqual(options);
    });
  }
});
