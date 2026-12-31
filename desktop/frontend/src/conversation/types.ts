// What the Mac reads out of a Claude Code, Codex or OpenCode transcript
// (agent_conversation.rs): the same entries lpm Link's Conversation view shows.

import type { GalleryChapter } from "../gallery/galleryModel";
import type { TokenUsage } from "../types";
import type { AgentVideo } from "./agentVideos";
import type { AnswerVideo } from "./answerVideo";
import type { ChatPin } from "./chatPins";

export type ToolWhat = "read" | "search" | "edit" | "run" | "other" | "think";
export type ToolState = "running" | "done" | "failed";

interface Entry {
  id: string;
  /** Epoch ms; for a tool call, when it was called. */
  at?: number;
  /** The host's mark of what it says; absent from a host that keeps no older entries current (keptEntries.ts). */
  v?: string;
}

// What a turn ran on and took, kept on its prompt (agent_conversation_turn.rs):
// the model as the transcript names it ("claude-fable-5-2"), its level, and
// the tokens its replies used, which the usage view prices.
export interface TurnStats {
  model?: string;
  effort?: string;
  tokens?: TokenUsage;
  fast?: boolean;
}

// Who lpm typed a prompt in for (prompt_origin.rs): lpm Link, an automation,
// Send later or dictation, or in an agent's own chat, Claude. `name` is the
// automation's, or which Send later.
export type PromptVia = "phone" | "automation" | "later" | "dictated" | "claude";

export interface PromptOrigin {
  via: PromptVia;
  name?: string;
}

export interface PromptItem extends Entry {
  kind: "prompt";
  text: string;
  /** `text` is only its start: useWholePrompt.ts reads the rest. */
  cut?: true;
  images?: number;
  turn?: TurnStats;
  origin?: PromptOrigin;
  /** The files as lpm saved them when its turn started, to undo the turn (agent_checkpoint_store.rs). */
  checkpoint?: string;
  /** Files its turn changed that were undone since, one by one or with the whole turn, as `path` on their edits. */
  undoneFiles?: string[];
}

// A picture, video or sound the reply names that is a file (agent_conversation_media.rs).
export interface ReplyMedia {
  path: string;
  kind: "image" | "video" | "audio";
  /** When the file was last written, in epoch ms: one written again at the same
   *  path is another. Absent from a host that doesn't say. */
  version?: number;
  /** lpm made it, so it shows as the reply rather than small under its words. */
  made?: boolean;
  width?: number;
  height?: number;
  /** A sound lpm made that isn't at its path anymore. */
  gone?: boolean;
  /** A video's or a sound's length in seconds. */
  duration?: number;
  poster?: string;
  /** What a video says, as a WebVTT file. */
  captions?: string;
  chapters?: GalleryChapter[];
}

export interface TextItem extends Entry {
  kind: "text";
  text: string;
  media?: ReplyMedia[];
}

// "background": work the agent sent off is over, and it takes it up in a turn of its own.
export type NoticeKind = "error" | "interrupted" | "compacted" | "warning" | "background";

export interface NoticeItem extends Entry {
  kind: "notice";
  text: string;
  /** What happened; absent from a host older than the kinds. */
  notice?: NoticeKind;
  /** On a background one: what the turn it starts ran on and took. */
  turn?: TurnStats;
  /** On an error a plan's limit made: Claude waited for the limit to reset and went on by itself. */
  resumed?: boolean;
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
  /** How big its context is: what its newest turn read and wrote. */
  tokens?: number;
  /** Its own transcript says it's over, before the session heard back from it. */
  ended?: boolean;
  /** It's over only because it went quiet: cut off, so it reported nothing. */
  quiet?: boolean;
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
  /** On a failed call: a later run of the same step in its turn passed. */
  retried?: true;
  /** On an edit: its turn edited another file of the same name. */
  sharesName?: true;
  /** On a failed call that wasn't: another step of its turn worked after it. */
  gotPast?: true;
  /** On a to-do update: the whole list after it. */
  todos?: Todo[];
  /** On a subagent's call. */
  agent?: AgentRun;
  /** On a command still running: the last lines it printed. */
  tail?: string[];
  /** On a command still running whose subject is what the agent said it's for: the command, on one line. */
  command?: string;
  /** On a command still running that waited to start, for a yes or for the calls before it: when it did, epoch ms. */
  began?: number;
  /** On a command that's over: how many seconds it ran, when that was long. */
  took?: number;
  /** On a thought ("Thought for 31s"): its words, when the transcript kept them. */
  thinking?: string;
  /** The web page it made or changed, to open: an artifact Claude published. */
  link?: string;
  /** On a plan put up for approval: the plan, as the Markdown the agent wrote. */
  plan?: string;
}

export type TeammateState = "message" | "finished" | "failed" | "idle";

// One message from another Claude session on the team (agent_conversation_teammate.rs).
export interface TeammateMessage {
  /** The sender's name on the team: "ios-port". */
  from: string;
  /** The color Claude gave the sender: "blue", "green", … */
  color?: string;
  /** The sender's own line on what it's about. */
  summary?: string;
  /** A message; a turn finished with a report, stopped on an error, or over with nothing to say. */
  state: TeammateState;
  /** Markdown: what it wrote, the report it finished with, or why it stopped. */
  text?: string;
}

// What teammates sent, delivered together. It wakes the agent, so a turn
// starts here as at a prompt, and keeps that turn's stats as a prompt does.
export interface TeammateItem extends Entry {
  kind: "teammate";
  messages: TeammateMessage[];
  turn?: TurnStats;
}

export type ConversationItem = PromptItem | TeammateItem | TextItem | NoticeItem | ToolItem;

// How full the session's context window is after its newest reply
// (agent_conversation_usage.rs), and what the session has cost where Claude's
// status line says.
export interface ConversationUsage {
  used: number;
  window: number;
  /** Percent of the window left. */
  left: number;
  cost?: number;
}

export interface ConversationFrame {
  ok: boolean;
  error?: string;
  reset?: boolean;
  items?: ConversationItem[];
  more?: boolean;
  usage?: ConversationUsage;
  /** The pinned messages, with a whole list and as they change; never from a host that keeps none. */
  pins?: ChatPin[];
  /** The videos made of its answers, sent like the pins, and why none can be made; neither from a host that makes none. */
  videos?: AnswerVideo[];
  videosOff?: string;
  /** The videos its own agent makes, whole whenever one moves on. */
  agentVideos?: AgentVideo[];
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
  /** Starts or ends with "…" where it's cut. */
  text: string;
  /** How many characters were left out before `text`, and after it. */
  earlier?: number;
  later?: number;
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
