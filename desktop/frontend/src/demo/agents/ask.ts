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
  // What's written in "Type something.", the answer of your own.
  typing: string;
  // Its line in the conversation.
  item: string;
}

// Under the agent's own answers, the two the CLI always adds: "Type something.",
// a box to write an answer of your own in, and "Chat about this", which hands
// the prompt back.
export const askRows = (ask: AgentAsk) => ask.options.length + 2;

const CHATTED = "chose to chat";

export type AskMove =
  | { selected: number }
  | { typing: string }
  | { picked: AgentAskOption | null; own?: string; chat?: boolean }
  | null;

// What a key does to the question on screen: a number or Enter answers, the
// arrows move the selection, Esc and Ctrl+C decline. In the box, keys write
// your answer, and its number or Enter sends it once it holds some.
export function askKey(asking: Asking, key: Key): AskMove {
  const { ask, selected, typing } = asking;
  const own = ask.options.length;
  const row = (n: number): AskMove => {
    if (n < own) return { picked: ask.options[n] };
    if (n > own) return { picked: null, chat: true };
    return typing ? { picked: null, own: typing } : { selected: own };
  };
  if (selected === own) {
    switch (key.name) {
      case "text":
      case "paste":
        return { typing: typing + key.text.replace(/\s+/g, " ") };
      case "backspace":
        return { typing: Array.from(typing).slice(0, -1).join("") };
      case "killStart":
        return { typing: "" };
    }
  }
  switch (key.name) {
    case "text": {
      const n = Number(key.text);
      return Number.isInteger(n) && n >= 1 && n <= askRows(ask) ? row(n - 1) : null;
    }
    case "up":
      return { selected: Math.max(0, selected - 1) };
    case "down":
      return { selected: Math.min(own + 1, selected + 1) };
    case "enter":
      return selected === own && !typing ? null : row(selected);
    case "escape":
    case "interrupt":
      return { picked: null };
    default:
      return null;
  }
}

// The question on screen, with its line in the conversation.
export function putAsk(sessionId: string, ask: AgentAsk): Asking {
  return { ask, selected: 0, typing: "", item: recordAsk(sessionId, ask.question) };
}

export interface AskAnswer {
  picked: AgentAskOption | null;
  // The answer as it reads, without the agent's "(Recommended)", or as you
  // wrote it; null for none.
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
  if ("typing" in move) {
    asking.typing = move.typing;
    return null;
  }
  const label = move.own ?? move.picked?.label.replace(RECOMMENDED, "") ?? null;
  recordAnswer(sessionId, asking.item, label ?? (move.chat ? CHATTED : null));
  return { picked: move.picked, label };
}
