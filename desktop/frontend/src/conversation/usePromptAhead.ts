import { useState } from "react";
import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import type { ConversationItem } from "./types";

// The transcript can hold a new prompt a moment before the agent's status tells
// of the turn it starts. Until that status changes, the prompt is taken as
// waiting on its answer rather than left as the turn before it ended. Not the
// prompt the conversation opened on, which may never have been answered, nor
// one written before the status began: Claude can write out the prompt of a
// turn that asks several things at once after its first question is up.
export function usePromptAhead(
  last: ConversationItem | undefined,
  status: PaneAgentStatus | null,
  openedOn: string | undefined,
): boolean {
  const told = status && `${status.state}:${status.since}:${status.until}`;
  const [heard, setHeard] = useState<{ prompt: string; told: string | null }>();
  const prompt = last?.kind === "prompt" && openedOn !== undefined && last.id !== openedOn ? last.id : undefined;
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

/** Whether `item` was written before what `status` tells of began. */
export function writtenBefore(item: ConversationItem, status: PaneAgentStatus): boolean {
  const began = status.until ?? status.since;
  return item.at !== undefined && began !== null && item.at < began;
}
