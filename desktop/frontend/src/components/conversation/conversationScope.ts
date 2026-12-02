import { createContext, useContext } from "react";
import type { AgentSessionRef } from "../../agentSession";

// What a row can do outside the conversation: open a file, review the
// changes, or hand text to the tab's composer.
export interface ConversationActions {
  openFile: (path: string) => void;
  reviewChanges: () => void;
  /** Into the composer, as a quote or as the text to send again. */
  quote: (text: string) => void;
  edit: (text: string) => void;
}

// What every row of one tab's conversation needs to read more and act.
export interface ConversationScope extends ConversationActions {
  projectName: string;
  session: AgentSessionRef;
  /** The agent is at work or waiting on a question: its last turn isn't over. */
  live: boolean;
}

export const ConversationScopeContext = createContext<ConversationScope | null>(null);

export function useConversationScope(): ConversationScope {
  const scope = useContext(ConversationScopeContext);
  if (!scope) throw new Error("useConversationScope outside a conversation");
  return scope;
}

// Soft fills of the text colour, so a surface reads on any theme.
export const SURFACE = "bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)]";
export const BUBBLE = "bg-[color-mix(in_srgb,var(--text-primary)_10%,transparent)]";
export const ROW_HOVER = "hover:bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)]";
export const CODE_FILL = "bg-[var(--bg-code,var(--bg-hover))]";
export const MONO = "font-mono text-[12.5px]";
export const PILL_BUTTON = `flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[var(--text-primary)] ${BUBBLE} hover:bg-[color-mix(in_srgb,var(--text-primary)_16%,transparent)]`;
export const LINK_BUTTON = "text-xs font-medium text-[var(--accent-blue)] hover:underline";
