import { createContext, useContext, type ReactNode, type RefObject } from "react";
import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";
import type { AgentSessionRef } from "../../agentSession";
import type { AgentSessionSummary, SessionRow } from "../../agentSessions";
import type { ComposerValue } from "../../composerValue";
import type { AgentVideo } from "../../conversation/agentVideos";
import type { AnswerVideo, AnswerVideoDepth } from "../../conversation/answerVideo";
import type { OwnWords } from "../../conversation/ownWords";
import type { PromptItem } from "../../conversation/types";
import type { AICLI } from "../../types";
import type { TerminalUsage } from "../../store/conversationUsage";
import type { ReadingOrigin } from "../../store/tts";
import type { VideoQuality } from "../../videoQuality";
import type { AnswerPath } from "./answerPaths";
import type { QuoteSource } from "./usePromptQuotes";
import { useKept } from "./useKept";

// What a row can do outside the conversation: open a file, review the
// changes, hand text to the tab's composer, or fork the session.
export interface ConversationActions {
  /** The project's other conversations, to find words in and open at them; absent where they can't be read. */
  chats?: { label: string; open: (session: AgentSessionSummary, query: string, item?: string) => void };
  openFile: (path: string, line?: number) => void;
  /** What changed in a file, on the viewer's diff. */
  openDiff: (path: string) => void;
  /** A path as it reads from the project's folder. */
  relative: (path: string) => string;
  /** A path the agent wrote, as this window reaches it on the agent's computer. */
  resolve: (path: string) => string;
  /** A path the agent wrote, opened as a click on it in the terminal would. */
  openPath: (path: AnswerPath) => void;
  /** Whether a path only the project or the disk can vouch for is a file. */
  isFile: (path: AnswerPath) => Promise<boolean>;
  reviewChanges: () => void;
  /** Sends a prompt to the tab's agent, saying why when it can't; false when it couldn't go. */
  send: (input: string | string[]) => boolean;
  showTerminal: () => void;
  /** Into the composer, as a quote or as the text to send again. */
  quote: (text: string) => void;
  /** A file into the composer at the caret, beside what's typed; absent for a chat with no composer. */
  mention?: (path: string) => void;
  /** `images`: the paths of the pictures its [Image #N] marks stand for. */
  edit: (text: string, images?: Record<string, string>) => void;
  /** The tab's composer, drawn where a sent prompt was to change it and send it again. */
  composer: (edit: PromptEdit) => ReactNode;
  /** Into a new tab, or a copy of the project, ending with the turn of entry `at`; absent for a session that can't fork there. */
  fork?: (at: string) => void;
  forkCopy?: (at: string) => void;
  /** Quotes words of entry `at` in a fork of the session, so this chat stays on its task; absent for an agent that can't fork. */
  askAside?: (at: string, text: string) => void;
  /** Onto another Claude account; absent where the tab can't move. */
  accounts?: AccountMove;
  /** On in another agent, from a memory of it; absent where the tab can't hand it over. */
  continueIn?: (agent: AICLI) => void;
  /** The tab a reply read aloud is from, for the player to name and go back to. */
  origin?: () => ReadingOrigin;
  /** Puts another of the project's tabs on screen. */
  openTab?: (terminalId: string) => void;
  /** The person's words in a prompt lpm sent with more around them; absent where every prompt is shown as sent. */
  own?: OwnWords;
  /** The project's recent conversations, for a chat with nothing in it yet to pick one up; absent where they can't be read. */
  recent?: RecentChats;
}

// Picking up one of the project's past conversations: its tab when it's open,
// else resumed in a new one.
export interface RecentChats {
  resume: (row: SessionRow) => void;
  /** The tab a conversation is open in, if any. */
  tabOf: (sessionId: string) => string | undefined;
  /** How many conversations the project's tabs have open. */
  openCount: () => number;
}

// A Claude tab carrying its conversation on on another of the machine's accounts.
export interface AccountMove {
  terminalId: string;
  move: (account: string, label: string) => void;
}

// A sent prompt open in the tab's composer, in its place.
export interface PromptEdit {
  /** The prompt, or what was typed over it before its row was drawn again. */
  seed: ComposerValue;
  /** Opened just now, not drawn again on coming back into view: the keyboard goes to it. */
  fresh: boolean;
  onChange: (value: ComposerValue) => void;
  /** Sent, or let go with Esc. */
  onDone: () => void;
  /** Runs once the prompt is ready to go and before it does: going back to
   *  before the prompt it takes the place of. False keeps it unsent. */
  before?: () => Promise<boolean>;
}

// A message as it's pinned: its entry, and its words for the pin to be read by.
export interface PinnableMessage {
  id: string;
  at?: number;
  text: string;
}

// Making a video of an answer, and stopping it or taking it away.
export interface AnswerVideoActions {
  start: (item: string, depth: AnswerVideoDepth, quality?: VideoQuality) => void;
  /** Makes a finished one again at another quality, its script and voice kept. */
  remake: (id: string, quality: VideoQuality) => void;
  remove: (id: string) => void;
}

// What every row of one tab's conversation needs to read more and act. It
// stays the same while the conversation goes on, so an answer isn't drawn again
// each time a turn starts or ends.
export interface ConversationScope extends ConversationActions {
  projectName: string;
  session: AgentSessionRef;
  /** The live terminal, whose composer's chips a sent prompt is read with. */
  terminalId?: string;
  /** The reply lines quoted in prompt `prompt` came from. */
  quoteSource?: (quote: string, prompt: string) => QuoteSource | null;
  /** Brings entry `id` into view. */
  showItem?: (id: string) => void;
  /** Pins a message to the chat, or unpins it; absent where pins can't be kept. */
  pin?: (message: PinnableMessage) => void;
  /** Videos of the answers; absent where the chat has none. */
  video?: AnswerVideoActions;
  /** Shows the own chat of the agent call `id` sent off, over this one's. */
  openAgent?: (id: string) => void;
  /** An entry shows more than the list carries, now that it's been read: find looks through it too. */
  onReadIn?: () => void;
  /** The conversation's scrolling list, which a reply read aloud keeps its words in view in. */
  scroller: RefObject<HTMLElement | null>;
  /** What's typed in each prompt open in the composer, by prompt, while the conversation shows. */
  drafts: Map<string, ComposerValue>;
}

// Where the conversation is at, for the few rows that show it.
export interface ConversationState {
  /** The agent is at work or waiting on a question: its last turn isn't over. */
  live: boolean;
  /** Find has words to look for, so every fold shows what it holds. */
  revealed: boolean;
  /** The last entry, the only one a next step is offered under. */
  newest?: string;
  /** The reply that offers the next steps it ends on: the last entry, between turns. */
  nextSteps?: string;
  /** How long each stopped turn ran, by its notice. */
  stopped: ReadonlyMap<string, number>;
  /** The edit whose diff shows under its row: the newest in the turn the agent is on. */
  preview?: string;
  /** Asks to go back to before a prompt; only for Claude Code between turns. */
  rewind?: (item: PromptItem) => void;
  /** Goes back to before a prompt for an edited copy to take its place, a turn
   *  in progress stopped first; false when it didn't. Only for Claude Code. */
  resend?: (item: PromptItem) => Promise<boolean>;
  /** How full the context window is now, which the newest compaction tells. */
  meter?: TerminalUsage;
  compaction?: string;
  /** The agents on the list over the composer, by call. */
  listed?: ReadonlySet<string>;
  /** The messages pinned to the chat. */
  pinned?: ReadonlySet<string>;
  /** The videos made of answers, by answer. */
  videos?: ReadonlyMap<string, AnswerVideo>;
  /** Why no more can be made here. */
  videosOff?: string;
  /** The videos the agent itself makes, by id. */
  agentVideos?: ReadonlyMap<string, AgentVideo>;
  /** The message a pin just led to, tinted for a moment. */
  arrived?: { id: string; n: number };
}

export const ConversationScopeContext = createContext<ConversationScope | null>(null);
// Held in a store rather than handed down as one value, so a row reads only what
// it shows: a new entry changes `newest` and `stopped`, and every prompt and
// fold drawing again for it is what made a long conversation slow.
export const ConversationStateContext = createContext<StoreApi<ConversationState>>(
  createStore<ConversationState>(() => ({ live: false, revealed: false, stopped: new Map() })),
);

export function useConversationScope(): ConversationScope {
  const scope = useContext(ConversationScopeContext);
  if (!scope) throw new Error("useConversationScope outside a conversation");
  return scope;
}

export function useConversationState<T>(select: (state: ConversationState) => T): T {
  return useStore(useContext(ConversationStateContext), select);
}

// Whether the fold kept as `key` shows what it holds, and the toggle for it:
// open while find looks through the conversation, so a match is never folded away.
// `first` is how it's drawn until the reader picks.
export function useFold(key: string, first = false): [boolean, () => void] {
  const revealed = useConversationState((state) => state.revealed);
  const [open, setOpen] = useKept(key, first);
  const shown = open || revealed;
  return [shown, () => setOpen(!shown)];
}

// Soft fills of the text colour, so a surface reads on any theme.
/** The conversation's column: as wide as a reader takes in, centered. */
export const COLUMN = "mx-auto w-full max-w-[760px] px-8";
/** How far right of the column a wide table may go: to its padding from the
 *  pane's edge, the pane being the rows' container, whose units grow with the
 *  reader's zoom. */
export const TABLE_ROOM =
  "[--pane:calc(100cqw/var(--zoom,1))] [--table-room:calc((var(--pane)-min(var(--pane),760px))/2)]";
export const SURFACE = "bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)]";
export const BUBBLE = "bg-[color-mix(in_srgb,var(--text-primary)_10%,transparent)]";
export const ROW_HOVER = "hover:bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)]";
export const CODE_FILL = "bg-[var(--bg-code,var(--bg-hover))]";
export const MONO = "font-mono text-[12.5px]";
export const FAINT_FILL = "bg-[color-mix(in_srgb,var(--text-primary)_9%,transparent)]";
export const HAIRLINE = "border-[color-mix(in_srgb,var(--text-primary)_9%,transparent)]";
/** What a finished turn's work holds, beside the line down from its own. */
export const RAIL = `ml-1.5 flex flex-col border-l pl-3 ${HAIRLINE}`;
export const HAIRLINE_DIVIDE = "divide-[color-mix(in_srgb,var(--text-primary)_9%,transparent)]";
export const FAILED_TINT = "bg-[color-mix(in_srgb,var(--accent-red)_6%,transparent)]";
export const FAILED_RING = "shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-red)_35%,transparent)]";
export const PILL_BUTTON = `flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[var(--text-primary)] ${BUBBLE} hover:bg-[color-mix(in_srgb,var(--text-primary)_16%,transparent)]`;
/** A row's own icon at its end; it needs a display of its own. */
export const ICON_BUTTON =
  "h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";
export const QUIET_BUTTON =
  "flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]";
/** A pill floating over the conversation, centered across it, and its usual surface. */
export const FLOATING_PILL =
  "absolute left-1/2 flex -translate-x-1/2 items-center rounded-full border text-xs font-medium shadow-lg";
export const FLOATING_SURFACE = "border-[var(--border)] bg-[var(--bg-secondary)]";
export const LINK_BUTTON = "text-xs font-medium text-[var(--accent-blue)] hover:underline";
/** The amber dot of who waits on an answer. */
export const ASK_DOT =
  "size-[7px] shrink-0 rounded-full bg-[var(--accent-amber)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent-amber)_18%,transparent)]";
/** A question the agent waits on: a plain surface, so the question and its
 *  answers read; the amber is left to the ring, the header and the answer ↵ would pick. */
export const ASK_SURFACE =
  "border border-[color-mix(in_srgb,var(--accent-amber)_32%,transparent)] bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)]";
export const ASK_CARD = `${ASK_SURFACE} shadow-[0_8px_24px_rgba(0,0,0,0.14)] outline-none focus-visible:border-[color-mix(in_srgb,var(--accent-amber)_70%,transparent)]`;
