import type { AgentVideo } from "./agentVideos";
import { keepUnchanged, type AnswerVideo } from "./answerVideo";
import type { ChatPin } from "./chatPins";
import type { ConversationFrame, ConversationItem, ConversationPage, ConversationUsage } from "./types";

// One tab's conversation as the view has it.
export interface ConversationList {
  items: ConversationItem[];
  /** There are entries before the first one. */
  more: boolean;
  /** The Mac has answered at least once. */
  loaded: boolean;
  error?: string;
  usage?: ConversationUsage;
  /** Absent where the computer running the chat can't keep any. */
  pins?: ChatPin[];
  /** The videos made of its answers, or why none can be; both absent where the host makes none. */
  videos?: AnswerVideo[];
  videosOff?: string;
  /** The videos its own agent makes. */
  agentVideos?: AgentVideo[];
}

export const EMPTY_LIST: ConversationList = { items: [], more: false, loaded: false };

const UNREADABLE = "Couldn't read the conversation.";

// A whole list keeps what was scrolled back to when it goes on from it; any
// other list is another conversation. A list of changes holds entries that
// changed, by id, and new ones.
export function applyFrame(list: ConversationList, frame: ConversationFrame): ConversationList {
  if (!frame.ok) {
    const error = frame.error || UNREADABLE;
    return list.error === error ? list : { ...list, error };
  }
  const incoming = frame.items ?? [];
  const usage = frame.usage ?? list.usage;
  const kept = frame.reset ? undefined : list;
  const pins = frame.pins ?? kept?.pins;
  const videos = frame.videos ? keepUnchanged(kept?.videos, frame.videos) : kept?.videos;
  const videosOff = frame.videosOff ?? kept?.videosOff;
  const agentVideos = frame.agentVideos ? keepUnchanged(kept?.agentVideos, frame.agentVideos) : kept?.agentVideos;
  const aside = { usage, pins, videos, videosOff, agentVideos };
  if (frame.reset) {
    const first = incoming[0];
    const head = first ? list.items.findIndex((item) => item.id === first.id) : -1;
    if (head > 0) {
      return { ...list, items: [...list.items.slice(0, head), ...incoming], loaded: true, error: undefined, ...aside };
    }
    return { items: incoming, more: frame.more ?? false, loaded: true, ...aside };
  }
  if (incoming.length === 0) {
    const same =
      usage === list.usage &&
      pins === list.pins &&
      videos === list.videos &&
      videosOff === list.videosOff &&
      agentVideos === list.agentVideos;
    return same ? list : { ...list, ...aside };
  }
  const items = [...list.items];
  for (const item of incoming) {
    const at = items.findLastIndex((known) => known.id === item.id);
    if (at === -1) items.push(item);
    else items[at] = item;
  }
  return { ...list, items, loaded: true, error: undefined, ...aside };
}

// Earlier entries asked for before `first`: dropped when the list no longer
// starts there, but for what they hold from before where it starts now.
export function prependPage(
  list: ConversationList,
  first: string,
  page: ConversationPage,
): ConversationList {
  const start = list.items[0]?.id;
  const end = start === first ? page.items.length : page.items.findIndex((item) => item.id === start);
  if (end === -1) return list;
  return { ...list, items: [...page.items.slice(0, end), ...list.items], more: page.more };
}
