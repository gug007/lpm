// @vitest-environment happy-dom
// Questions Claude Code 2.1.358 drew (2026-12-28), as its output was: it jumps to the
// column it counted for each word, so text in the wrong one lands on other text. The
// Mac's own terminal reads the same ones (agent_dialog_width_tests.rs).
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { Terminal } from "@xterm/xterm";
import { describe, expect, it } from "vitest";
import { sameDialog, type AgentDialog } from "./agentDialog";
import { screenDialog } from "./components/terminal/screenDialog";
import captured from "./terminalWidth.captures.json";

interface Asked {
  question: string;
  answers?: string[][];
  tabs?: string[];
  tab?: number;
}

interface Capture {
  name: string;
  cols: number;
  rows: number;
  /** `dialog` is left out where only the highlight moved. */
  steps: { drawn: string; dialog?: Asked }[];
  top: number;
  screen: string[];
}

const captures: Capture[] = captured;

function terminal(cols: number, rows: number): Terminal {
  const term = new Terminal({ cols, rows, allowProposedApi: true });
  term.loadAddon(new Unicode11Addon());
  term.unicode.activeVersion = "11";
  return term;
}

function screenRows(term: Terminal): string[] {
  const row = (_: unknown, y: number) => term.buffer.active.getLine(y)!.translateToString(true).trimEnd();
  return Array.from({ length: term.rows }, row);
}

describe("a question in any script, and with emoji", () => {
  it.each(captures)("reads as Claude wrote it: $name", async ({ cols, rows, steps, top, screen }) => {
    const term = terminal(cols, rows);
    let asked: Asked | undefined;
    let before: AgentDialog | null = null;
    for (const step of steps) {
      await new Promise<void>((done) => term.write(step.drawn, done));
      const dialog = screenDialog(term)!;
      if (step.dialog) asked = step.dialog;
      else expect(sameDialog(before!, dialog)).toBe(true);
      expect(dialog.question).toBe(asked!.question);
      const answers = dialog.options.slice(0, asked!.answers?.length).map((o) => [o.label, o.description]);
      if (asked!.answers) expect(answers).toEqual(asked!.answers);
      expect(dialog.tabs?.map((tab) => tab.label)).toEqual(asked!.tabs);
      expect(dialog.tabs?.findIndex((tab) => tab.current)).toBe(asked!.tab);
      before = dialog;
    }
    expect(screenRows(term).slice(top, top + screen.length)).toEqual(screen);
    term.dispose();
  });
});
