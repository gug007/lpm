import { create } from "zustand";
import type { AgentSessionRef } from "../agentSession";
import type { ComposerImage } from "../composerValue";
import type { AICLI } from "../types";

export type SupportPhase = "searching" | "matched" | "preparing" | "starting" | "chatting" | "failed";

/** An issue or pull request on lpm's GitHub. */
export interface SupportReport {
  number: number;
  title: string;
  url: string;
  open: boolean;
  pull: boolean;
  merged: boolean;
  comments: number;
}

/** Something the user attached to the report, kept where the agent can read it. */
export interface SupportAttachment {
  id: string;
  kind: "screenshot" | "log" | "config" | "file";
  /** The chip's words, such as "lpm log · 214 lines, reviewed". */
  label: string;
  path: string;
}

export interface SupportChat {
  id: string;
  report: string;
  images: ComposerImage[];
  attachments: SupportAttachment[];
  cli: AICLI;
  model: string;
  phase: SupportPhase;
  error?: string;
  version?: string;
  platform?: string;
  /** The same report already on GitHub, and how long finding it took. */
  match?: SupportReport;
  searchSeconds?: number;
  /** The chat's checkout of lpm's source, once made. */
  cwd?: string;
  terminalId?: string;
  /** The agent's session, known up front for Claude and once it starts for the others. */
  session?: AgentSessionRef;
}

/** A chat whose agent runs. */
export type LiveSupportChat = SupportChat & { cwd: string; terminalId: string };

export const isLive = (chat: SupportChat): chat is LiveSupportChat =>
  chat.phase === "chatting" && !!chat.cwd && !!chat.terminalId;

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
