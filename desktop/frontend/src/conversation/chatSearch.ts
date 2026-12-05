import type { ResumableProvider } from "../agentSession";
import type { AgentSessionSummary } from "../agentSessions";
import { cleanPrompt } from "../sessionText";

// One place another of the project's conversations says the words
// (agent_conversation_search.rs).
export interface ChatHit {
  provider: Extract<ResumableProvider, "claude" | "codex">;
  sessionId: string;
  title?: string | null;
  preview?: string | null;
  updatedAt: number;
  gitBranch?: string | null;
  account?: string | null;
  saidBy: "prompt" | "reply";
  before: string;
  found: string;
  after: string;
}

export interface ChatSearch {
  hits: ChatHit[];
  /** How many conversations were read. */
  searched: number;
  /** Older conversations were left unread. */
  more: boolean;
}

export const NO_CHAT_SEARCH: ChatSearch = { hits: [], searched: 0, more: false };

/** Words shorter than this find too much to be worth reading every transcript for. */
export const CHAT_SEARCH_MIN = 2;

export const chatTitle = (hit: ChatHit) => cleanPrompt(hit.title) || cleanPrompt(hit.preview) || "Untitled session";

/** The conversation a hit is in, as the Resume picker knows it. */
export const chatSession = (hit: ChatHit): AgentSessionSummary => ({
  provider: hit.provider,
  sessionId: hit.sessionId,
  title: hit.title,
  preview: hit.preview,
  updatedAt: hit.updatedAt,
  gitBranch: hit.gitBranch,
  account: hit.account,
});

/** A conversation's hits together, newest conversation first, as the search sent them. */
export function chatGroups(hits: ChatHit[]): { sessionId: string; hits: ChatHit[] }[] {
  const groups = new Map<string, ChatHit[]>();
  for (const hit of hits) groups.set(hit.sessionId, [...(groups.get(hit.sessionId) ?? []), hit]);
  return [...groups].map(([sessionId, held]) => ({ sessionId, hits: held }));
}
