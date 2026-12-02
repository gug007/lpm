// What the Mac reads out of a Claude Code or Codex transcript
// (agent_conversation.rs): the same entries lpm Link's Conversation view shows.

export type ToolWhat = "read" | "search" | "edit" | "run" | "other";
export type ToolState = "running" | "done" | "failed";

interface Entry {
  id: string;
  /** Epoch ms; for a tool call, when it was called. */
  at?: number;
}

export interface PromptItem extends Entry {
  kind: "prompt";
  text: string;
  images?: number;
}

export interface TextItem extends Entry {
  kind: "text";
  text: string;
}

export interface NoticeItem extends Entry {
  kind: "notice";
  text: string;
}

export interface ToolItem extends Entry {
  kind: "tool";
  what: ToolWhat;
  verb: string;
  subject?: string;
  code?: boolean;
  path?: string;
  added?: number;
  removed?: number;
  note?: string;
  state: ToolState;
}

export type ConversationItem = PromptItem | TextItem | NoticeItem | ToolItem;

export interface ConversationFrame {
  ok: boolean;
  error?: string;
  reset?: boolean;
  items?: ConversationItem[];
  more?: boolean;
}

export interface ConversationPage {
  ok: boolean;
  items: ConversationItem[];
  more: boolean;
}

export type PartStyle = "code" | "diff" | "markdown";

export interface ConversationPart {
  label?: string;
  style: PartStyle;
  text: string;
}

export interface ConversationDetail {
  ok: boolean;
  item: string;
  parts: ConversationPart[];
}

export interface ConversationPicture {
  ok: boolean;
  mime: string;
  data: string;
}

export function isLookup(item: ConversationItem): item is ToolItem {
  return item.kind === "tool" && (item.what === "read" || item.what === "search");
}
