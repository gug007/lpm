import { create } from "zustand";
import type { AgentSessionRef } from "../agentSession";
import type { ComposerImage } from "../composerValue";
import type { AgentPick } from "./supportPick";

export type SupportPhase = "searching" | "matched" | "preparing" | "starting" | "chatting" | "failed";

/** An open issue or pull request on lpm's GitHub. */
export interface SupportReport {
  number: number;
  title: string;
  url: string;
  pull: boolean;
  comments: number;
}

/** A report fixed on lpm's main that this app doesn't have yet. */
export interface FixedReport {
  number: number;
  title: string;
  url: string;
  pull: boolean;
  /** When it was merged, or closed as done. */
  at: string;
  /** The first lpm with the fix; null while no release has it. */
  version: string | null;
  /** That release is a Beta build. */
  beta: boolean;
  /** The lpm this app's update installs, when that one has the fix. */
  update: string | null;
}

export interface SupportMatches {
  open: SupportReport | null;
  fixed: FixedReport | null;
}

/** The pull request the chat's agent opened on lpm's GitHub. */
export interface SupportPull {
  number: number;
  url: string;
  title: string;
}

/** Something the user attached to the report, kept where the agent can read it. */
export interface SupportAttachment {
  id: string;
  kind: "screenshot" | "picture" | "log" | "config" | "file" | "recording";
  /** The chip's words, such as "lpm log · 214 lines, reviewed". */
  label: string;
  path: string;
}

export interface SupportChat extends AgentPick {
  id: string;
  report: string;
  images: ComposerImage[];
  attachments: SupportAttachment[];
  phase: SupportPhase;
  error?: string;
  version?: string;
  platform?: string;
  /** The same report already on GitHub, open or fixed, and how long finding it took. */
  match?: SupportReport;
  fixed?: FixedReport;
  searchSeconds?: number;
  /** The chat's checkout of lpm's source, once made. */
  cwd?: string;
  terminalId?: string;
  /** The agent's session, known up front for Claude and once it starts for the others. */
  session?: AgentSessionRef;
  pull?: SupportPull;
  /** The fix last taken to a GitHub issue. */
  sentPatch?: string;
  /** The user's answer to whether support helped, once they gave one. */
  helped?: boolean;
}

/** A chat whose agent runs. */
export type LiveSupportChat = SupportChat & { cwd: string; terminalId: string };

export const isLive = (chat: SupportChat): chat is LiveSupportChat =>
  chat.phase === "chatting" && !!chat.cwd && !!chat.terminalId;

/** Whether terminal `id` is the running support chat's, which no tab shows. */
export function isSupportTerminal(id: string | null): boolean {
  const { chat } = useSupportChat.getState();
  return !!id && !!chat && isLive(chat) && chat.terminalId === id;
}

/** Where the chat keeps what is typed to it. */
export const supportHistoryKey = (chatId: string) => `support:${chatId}`;

/** Names the download of the chat's source in its progress events. */
export const supportCloneId = (chatId: string) => `support-${chatId}`;

interface SupportChatState {
  chat: SupportChat | null;
  begin: (chat: SupportChat) => void;
  /** Changes chat `id`, which may have ended meanwhile. */
  update: (id: string, patch: Partial<SupportChat>) => void;
  clear: () => void;
}

// The support window's one chat, kept apart from the window so closing it
// leaves the agent working and opening it again finds the chat where it was.
export const useSupportChat = create<SupportChatState>((set) => ({
  chat: null,
  begin: (chat) => set({ chat }),
  update: (id, patch) => set((s) => (s.chat?.id === id ? { chat: { ...s.chat, ...patch } } : s)),
  clear: () => set({ chat: null }),
}));
