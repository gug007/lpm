import type { CommandMap } from "../backend";
import type { AgentVideo } from "../../conversation/agentVideos";
import type { AnswerVideo } from "../../conversation/answerVideo";
import type { ChatPin } from "../../conversation/chatPins";
import type { ConversationItem } from "../../conversation/types";
import { demoAgentConversation, demoConversation, demoEdits, demoStepParts, forkConversation } from "../agents/transcript";
import { savedChat } from "../agents/savedChat";
import { demoUsage } from "../agents/turnTokens";
import { demoAgentVideos } from "./agentVideos";
import { answerVideoCommands, demoVideos } from "./answerVideos";
import { chatPinCommands, demoPins } from "./chatPins";
import { checkpointCommands } from "./checkpoints";
import { project } from "./state";
import { seededSession } from "./terminals";

// Each open Conversation view: the session list it read, how much of it it
// was sent, the last edit it saw and the pins and videos it was told of. A poll sends what was added or changed
// since, as the Mac's feed does, and a list started afresh whole.
interface Watched {
  items: ConversationItem[];
  sent: number;
  edit: number;
  pins?: ChatPin[];
  videos?: AnswerVideo[];
  agentVideos?: AgentVideo[];
}
const watched = new Map<string, Watched>();

// An agent whose transcript isn't there yet reads as empty, as on the Mac,
// which keeps looking.
const UNSEEN: ConversationItem[] = [];

function chatOf(sessionId: string): ConversationItem[] {
  const items = demoConversation(sessionId);
  const seed = items.length === 0 ? seededSession(sessionId) : undefined;
  return seed ? savedChat(sessionId, seed) : items;
}

const str = (value: unknown) => (typeof value === "string" ? value : "");

export const conversationCommands: CommandMap = {
  agent_conversation_poll: (args) => {
    const sessionId = str(args.sessionId);
    if (args.agent) {
      const items = demoAgentConversation(sessionId, str(args.agent)) ?? UNSEEN;
      if (watched.get(str(args.watch))?.items === items) return null;
      watched.set(str(args.watch), { items, sent: items.length, edit: 0 });
      return { ok: true, reset: true, items: structuredClone(items), more: false };
    }
    const items = chatOf(sessionId);
    const last = watched.get(str(args.watch));
    const reset = last?.items !== items;
    const edits = demoEdits(sessionId, reset ? 0 : last.edit);
    const pins = demoPins(sessionId);
    const repinned = reset || last.pins !== pins;
    const videos = demoVideos(sessionId);
    const refilmed = reset || last.videos !== videos;
    const agentVideos = demoAgentVideos(sessionId);
    const filming = reset ? agentVideos.length > 0 : last.agentVideos !== agentVideos;
    if (!reset && last.sent === items.length && edits.ids.size === 0 && !repinned && !refilmed && !filming) return null;
    watched.set(str(args.watch), { items, sent: items.length, edit: edits.last, pins, videos, agentVideos });
    const changed = reset ? items : [...items.slice(0, last.sent).filter((item) => edits.ids.has(item.id)), ...items.slice(last.sent)];
    const usage = args.provider === "opencode" ? undefined : demoUsage(items, args.provider === "codex" ? "codex" : "claude");
    return {
      ok: true,
      reset,
      items: structuredClone(changed),
      more: false,
      usage,
      ...(repinned ? { pins: structuredClone(pins) } : {}),
      ...(refilmed ? { videos: structuredClone(videos) } : {}),
      ...(filming ? { agentVideos: structuredClone(agentVideos) } : {}),
    };
  },
  // A fork's first prompt of its own, which names its tab (agent_fork_title.rs).
  agent_fork_title: (args) => {
    const asked = demoConversation(str(args.sessionId)).find(
      (item) => item.kind === "prompt" && (item.at ?? 0) > Number(args.since) && !/^\/[^/\s]+(\s|$)/.test(item.text),
    );
    return asked?.kind === "prompt" ? asked.text.split(/(?<=[.?!]) |\n/)[0].replace(/\.$/, "").slice(0, 44) : null;
  },
  // The newest reply in a sample session, as the Mac reads it from the transcript.
  agent_last_answer: (args) => {
    const reply = chatOf(str(args.sessionId)).findLast((item) => item.kind === "text");
    return reply?.kind === "text" ? reply.text : null;
  },
  agent_recent_answers: (args) =>
    chatOf(str(args.sessionId))
      .flatMap((item) => (item.kind === "text" ? [{ text: item.text, at: item.at ?? null }] : []))
      .reverse()
      .slice(0, Number(args.limit)),
  agent_conversation_close: (args) => {
    watched.delete(str(args.watch));
    return null;
  },
  copy_claude_session_for_fork: (args) =>
    !!args.at && forkConversation(str(args.sessionId), str(args.at), args.forkId ? str(args.forkId) : undefined),
  // The demo's /rewind cuts its transcript itself.
  agent_conversation_rewound: () => null,
  note_prompt_origin: () => null,
  agent_conversation_page: () => ({ ok: true, items: [], more: false }),
  // The demo keeps no past conversations on disk to search.
  agent_conversation_search: () => ({ hits: [], searched: 0, more: false }),
  palette_chat_search: () => ({ hits: [], searched: 0, more: false }),
  agent_conversation_detail: (args) => {
    const parts = demoStepParts(str(args.sessionId), str(args.item), project(str(args.projectName))?.git.changes);
    if (!parts) throw new Error("This isn't in the conversation any more.");
    return { ok: true, item: str(args.item), parts };
  },
  agent_conversation_image: () => {
    throw new Error("The image is no longer on this Mac.");
  },
  ...checkpointCommands,
  ...chatPinCommands,
  ...answerVideoCommands,
};
