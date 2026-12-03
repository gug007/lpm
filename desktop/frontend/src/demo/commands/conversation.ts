import type { CommandMap } from "../backend";
import type { ConversationItem } from "../../conversation/types";
import { demoConversation, demoStepParts } from "../agents/transcript";
import { project } from "./state";

// Each open Conversation view: the session list it read and how much of it it
// was sent. A session's entries are only ever added to, so a poll sends what
// was added since, as the Mac's feed does, and a list started afresh whole.
const watched = new Map<string, { items: ConversationItem[]; sent: number }>();

const str = (value: unknown) => (typeof value === "string" ? value : "");

export const conversationCommands: CommandMap = {
  agent_conversation_poll: (args) => {
    const items = demoConversation(str(args.sessionId));
    const last = watched.get(str(args.watch));
    const reset = last?.items !== items;
    if (!reset && last.sent === items.length) return null;
    watched.set(str(args.watch), { items, sent: items.length });
    const added = reset ? items : items.slice(last.sent);
    return { ok: true, reset, items: structuredClone(added), more: false };
  },
  agent_conversation_close: (args) => {
    watched.delete(str(args.watch));
    return null;
  },
  // The demo's /rewind cuts its transcript itself.
  agent_conversation_rewound: () => null,
  agent_conversation_page: () => ({ ok: true, items: [], more: false }),
  agent_conversation_detail: (args) => {
    const parts = demoStepParts(str(args.sessionId), str(args.item), project(str(args.projectName))?.git.changes);
    if (!parts) throw new Error("This isn't in the conversation any more.");
    return { ok: true, item: str(args.item), parts };
  },
  agent_conversation_image: () => {
    throw new Error("The image is no longer on this Mac.");
  },
};
