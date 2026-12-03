import { createContext, useContext } from "react";
import type { AgentSessionRef } from "../../agentSession";
import type { AnswerPath } from "./answerPaths";

// What a row can do outside the conversation: open a file, review the
// changes, hand text to the tab's composer, or fork the session.
export interface ConversationActions {
  openFile: (path: string) => void;
  /** A path the agent wrote, opened as a click on it in the terminal would. */
  openPath: (path: AnswerPath) => void;
  /** Whether a path only the project or the disk can vouch for is a file. */
  isFile: (path: AnswerPath) => Promise<boolean>;
  reviewChanges: () => void;
  /** Into the composer, as a quote or as the text to send again. */
  quote: (text: string) => void;
  edit: (text: string) => void;
  /** Into a new tab, or a copy of the project; absent for a session that can't fork. */
  fork?: () => void;
  forkCopy?: () => void;
}

// What every row of one tab's conversation needs to read more and act. It
// stays the same while the conversation goes on, so an answer isn't drawn again
// each time a turn starts or ends.
export interface ConversationScope extends ConversationActions {
  projectName: string;
  session: AgentSessionRef;
}

// Where the conversation is at, for the few rows that show it.
export interface ConversationState {
  /** The agent is at work or waiting on a question: its last turn isn't over. */
  live: boolean;
  /** Find has words to look for, so every folded turn shows what it holds. */
  revealed: boolean;
}

export const ConversationScopeContext = createContext<ConversationScope | null>(null);
export const ConversationStateContext = createContext<ConversationState>({ live: false, revealed: false });

export function useConversationScope(): ConversationScope {
  const scope = useContext(ConversationScopeContext);
  if (!scope) throw new Error("useConversationScope outside a conversation");
  return scope;
}

export const useConversationState = (): ConversationState => useContext(ConversationStateContext);

// Soft fills of the text colour, so a surface reads on any theme.
export const SURFACE = "bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)]";
export const BUBBLE = "bg-[color-mix(in_srgb,var(--text-primary)_10%,transparent)]";
export const ROW_HOVER = "hover:bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)]";
export const CODE_FILL = "bg-[var(--bg-code,var(--bg-hover))]";
export const MONO = "font-mono text-[12.5px]";
export const FAINT_FILL = "bg-[color-mix(in_srgb,var(--text-primary)_9%,transparent)]";
export const HAIRLINE = "border-[color-mix(in_srgb,var(--text-primary)_9%,transparent)]";
export const HAIRLINE_DIVIDE = "divide-[color-mix(in_srgb,var(--text-primary)_9%,transparent)]";
export const FAILED_TINT = "bg-[color-mix(in_srgb,var(--accent-red)_6%,transparent)]";
export const PILL_BUTTON = `flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[var(--text-primary)] ${BUBBLE} hover:bg-[color-mix(in_srgb,var(--text-primary)_16%,transparent)]`;
export const LINK_BUTTON = "text-xs font-medium text-[var(--accent-blue)] hover:underline";
