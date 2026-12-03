import { RECOMMENDED } from "../../conversation/ask";
import type { AgentStep, ReplyIntent } from "../seed/types";
import type { Key } from "./keys";
import { recordAnswer, recordAsk } from "./transcript";

export interface AgentAskOption {
  label: string;
  description: string;
  // What the agent goes on to do once this is picked.
  steps: AgentStep[];
  intent?: ReplyIntent;
}

// A question an agent puts with a choice of answers, as Claude Code's
// AskUserQuestion does. `said` is the same question in plain words, for an
// agent that has no such dialog.
export interface AgentAsk {
  header: string;
  question: string;
  options: AgentAskOption[];
  said: string;
}

export interface Asking {
  ask: AgentAsk;
  selected: number;
  // Its line in the conversation.
  item: string;
}

// Under the agent's own answers, the two the CLI always adds: "Type something."
// and "Chat about this", both handing the prompt back.
export const askRows = (ask: AgentAsk) => ask.options.length + 2;

export type AskMove = { selected: number } | { picked: AgentAskOption | null } | null;

// What a key does to the question on screen: a number or Enter answers, the
// arrows move the selection, Esc and Ctrl+C decline; anything else is ignored.
export function askKey(asking: Asking, key: Key): AskMove {
  const rows = askRows(asking.ask);
  const pick = (row: number) => ({ picked: asking.ask.options[row] ?? null });
  switch (key.name) {
    case "text": {
      const n = Number(key.text);
      return Number.isInteger(n) && n >= 1 && n <= rows ? pick(n - 1) : null;
    }
    case "up":
      return { selected: Math.max(0, asking.selected - 1) };
    case "down":
      return { selected: Math.min(rows - 1, asking.selected + 1) };
    case "enter":
      return pick(asking.selected);
    case "escape":
    case "interrupt":
      return { picked: null };
    default:
      return null;
  }
}

// The question on screen, with its line in the conversation.
export function putAsk(sessionId: string, ask: AgentAsk): Asking {
  return { ask, selected: 0, item: recordAsk(sessionId, ask.question) };
}

export interface AskAnswer {
  picked: AgentAskOption | null;
  // The answer as it reads, without the agent's "(Recommended)"; null for none.
  label: string | null;
}

// A key on the question on screen: the arrows move its selection; an answer, or
// none, closes its line in the conversation and is handed back.
export function answerAsk(sessionId: string, asking: Asking, key: Key): AskAnswer | null {
  const move = askKey(asking, key);
  if (!move) return null;
  if ("selected" in move) {
    asking.selected = move.selected;
    return null;
  }
  const label = move.picked?.label.replace(RECOMMENDED, "") ?? null;
  recordAnswer(sessionId, asking.item, label);
  return { picked: move.picked, label };
}
