import { useState } from "react";
import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import type { ConversationItem } from "./types";

// The transcript can hold a new prompt a moment before the agent's status tells
// of the turn it starts. Until that status changes, the prompt is taken as
// waiting on its answer rather than left as the turn before it ended. Not the
// prompt the conversation opened on, which may never have been answered.
export function usePromptAhead(
  last: ConversationItem | undefined,
  status: PaneAgentStatus | null,
  openedOn: string | undefined,
): boolean {
  const told = status && `${status.state}:${status.since}:${status.until}`;
  const [heard, setHeard] = useState<{ prompt: string; told: string | null }>();
  const prompt = last?.kind === "prompt" && openedOn !== undefined && last.id !== openedOn ? last.id : undefined;
  if (prompt !== undefined && heard?.prompt !== prompt) setHeard({ prompt, told });
  return prompt !== undefined && heard?.prompt === prompt && heard.told === told && status !== null && status.state !== "working";
}
