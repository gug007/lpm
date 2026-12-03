// What the Mac reads out of a Claude Code or Codex transcript
// (agent_conversation.rs): the same entries lpm Link's Conversation view shows.

import type { GalleryChapter } from "../gallery/galleryModel";

export type ToolWhat = "read" | "search" | "edit" | "run" | "other" | "think";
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

// A picture or video the reply names that is a file (agent_conversation_media.rs).
export interface ReplyMedia {
  path: string;
  kind: "image" | "video";
  /** lpm made it, so it shows as the reply rather than small under its words. */
  made?: boolean;
  width?: number;
  height?: number;
  /** A video's length in seconds. */
  duration?: number;
  poster?: string;
  chapters?: GalleryChapter[];
}

export interface TextItem extends Entry {
  kind: "text";
  text: string;
  media?: ReplyMedia[];
}

export type NoticeKind = "error" | "interrupted" | "compacted";

export interface NoticeItem extends Entry {
  kind: "notice";
  text: string;
  /** What happened; absent from a host older than the kinds. */
  notice?: NoticeKind;
}

export type TodoState = "pending" | "active" | "done";

export interface Todo {
  text: string;
  state: TodoState;
}

// A subagent's run: its kind ("Explore"), and once it's back, how long it
// took in seconds, how many steps it took, and the start of its report. While
// it works, the steps it has taken so far and the newest ("Searching retry").
export interface AgentRun {
  kind?: string;
  took?: number;
  steps?: number;
  report?: string;
  now?: string;
}

export interface ToolItem extends Entry {
  kind: "tool";
  what: ToolWhat;
  verb: string;
  /** While it runs: what `verb` becomes once it's over ("Ran"). */
  past?: string;
  subject?: string;
  code?: boolean;
  path?: string;
  added?: number;
  removed?: number;
  note?: string;
  state: ToolState;
  /** On a to-do update: the whole list after it. */
  todos?: Todo[];
  /** On a subagent's call. */
  agent?: AgentRun;
  /** On a command still running: the last lines it printed. */
  tail?: string[];
  /** On a thought ("Thought for 31s"): its words, when the transcript kept them. */
  thinking?: string;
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
