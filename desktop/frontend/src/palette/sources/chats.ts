import type { AgentSessionSummary } from "../../agentSessions";
import { displayNameForProjectName } from "../../components/ProjectNameDisplay";
import { chatSession, chatTitle, type ChatHit } from "../../conversation/chatSearch";
import type { ProjectInfo } from "../../types";
import type { PaletteItem } from "../types";
import { whereDetail, type Machines } from "./where";

// One place a project's conversation says the words (palette_chat_search.rs).
export interface PaletteChatHit extends ChatHit {
  projectName: string;
}

export interface ChatActs {
  open: (project: string, session: AgentSessionSummary, query: string) => void;
}

const SAID_BY = { prompt: "you", reply: "agent" } as const;

// A conversation's first hit stands for it; the conversation opens on the words.
export function chatItems(
  hits: readonly PaletteChatHit[],
  projects: ProjectInfo[],
  query: string,
  acts: ChatActs,
  machines: Machines = {},
): PaletteItem[] {
  const seen = new Set<string>();
  const items: PaletteItem[] = [];
  for (const hit of hits) {
    const key = `${hit.projectName}\u0000${hit.sessionId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: `chat:${key}`,
      kind: "chat",
      title: chatTitle(hit),
      detail: whereDetail(displayNameForProjectName(hit.projectName, projects), hit.projectName, machines),
      status: SAID_BY[hit.saidBy],
      snippet: { before: hit.before, found: hit.found, after: hit.after },
      open: { label: "Open", run: () => acts.open(hit.projectName, chatSession(hit), query.trim()) },
    });
  }
  return items;
}
