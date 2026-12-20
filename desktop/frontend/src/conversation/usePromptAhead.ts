import { useState } from "react";
import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import { COMMAND_RE } from "./promptPieces";
import type { ConversationItem } from "./types";

// The transcript can hold a new prompt a moment before the agent's status tells
// of the turn it starts. Until that status changes, the prompt is taken as
// waiting on its answer rather than left as the turn before it ended. Not the
// prompt the conversation opened on, which may never have been answered, nor
// one written before the status began: Claude can write out the prompt of a
// turn that asks several things at once after its first question is up. Nor a
// slash command: Claude runs some itself (/effort, /model) and starts no turn,
// so no status ever moves for them; one that does start a turn is waited on
// once the status says the agent works.
export function usePromptAhead(
  last: ConversationItem | undefined,
  status: PaneAgentStatus | null,
  openedOn: string | undefined,
): boolean {
  const told = status && `${status.state}:${status.since}:${status.until}`;
  const [heard, setHeard] = useState<{ prompt: string; told: string | null }>();
  const prompt = newPrompt(last, openedOn);
  if (prompt !== undefined && heard?.prompt !== prompt) setHeard({ prompt, told });
  return (
    last !== undefined &&
    prompt !== undefined &&
    heard?.prompt === prompt &&
    heard.told === told &&
    status !== null &&
    status.state !== "working" &&
    !writtenBefore(last, status)
  );
}

/** The id of `last` when it's a prompt sent since the conversation opened on
 *  `openedOn` that only the model answers. */
export function newPrompt(last: ConversationItem | undefined, openedOn: string | undefined): string | undefined {
  if (last?.kind !== "prompt" || openedOn === undefined || last.id === openedOn) return undefined;
  return COMMAND_RE.test(last.text) ? undefined : last.id;
}

/** Whether `item` was written before what `status` tells of began. */
export function writtenBefore(item: ConversationItem, status: PaneAgentStatus): boolean {
  const began = status.until ?? status.since;
  return item.at !== undefined && began !== null && item.at < began;
}
