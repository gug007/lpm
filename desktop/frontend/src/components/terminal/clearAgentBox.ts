import type { Terminal } from "@xterm/xterm";
import { codexBox } from "../../conversation/codexScreen";
import { inputBoxRow } from "../../conversation/rewindScreen";
import { typedLines } from "../../conversation/typedLines";
import { screenLines } from "./consoleActions";

// Claude's detailed view (Ctrl+O) covers its message box, and drops what's typed.
const DETAILED_VIEW = /\bctrl\+o to toggle\b/i;
const LEAVE_VIEW = "\x0f";
// Claude sets its draft aside, and brings it back once the next message is sent.
const SET_ASIDE = "\x13";
// Codex puts its draft in its history, where ↑ finds it. Pressed on an empty box
// it would stop the turn instead.
const PUT_AWAY = "\x03";
// Out of shell mode, where an empty box would run a message as a command.
const LEAVE_SHELL = "\x7f";

type BoxAgent = "claude" | "codex";

const typedRows = (term: Terminal) => {
  const top = term.buffer.active.baseY;
  return typedLines(term, top, top + term.rows);
};

const boxRow = (term: Terminal, agent: BoxAgent): string | null =>
  agent === "codex" ? codexBox(screenLines(term), typedRows(term)) : inputBoxRow(typedRows(term));

function inTheWay(term: Terminal, agent: BoxAgent): string | null {
  const box = boxRow(term, agent);
  if (box === null) {
    const covered = agent === "claude" && screenLines(term).some((row) => DETAILED_VIEW.test(row));
    return covered ? LEAVE_VIEW : null;
  }
  if (box.slice(1).trim()) return agent === "codex" ? PUT_AWAY : SET_ASIDE;
  return box.startsWith("!") ? LEAVE_SHELL : null;
}

/** Whether an agent is up: it has focus reports on for as long as it runs. Once it
 *  quits, its box is only what it left on the screen, and keys go to the shell. */
export const reportsFocus = (term: Terminal): boolean => term.modes.sendFocusMode;

/** Leaves the agent's message box empty and taking messages, whatever its
 *  terminal was left in, so a message goes out alone and to the agent. */
export async function clearAgentBox(
  target: { term: Terminal },
  agent: BoxAgent,
  press: (key: string) => Promise<unknown>,
  until: (done: () => boolean) => Promise<boolean>,
): Promise<void> {
  if (!reportsFocus(target.term)) return;
  const tried = new Set<string>();
  const next = () => inTheWay(target.term, agent);
  for (let key = next(); key && !tried.has(key); key = next()) {
    const pressed = key;
    tried.add(pressed);
    await press(pressed);
    await until(() => next() !== pressed && (pressed !== LEAVE_VIEW || boxRow(target.term, agent) !== null));
  }
}
