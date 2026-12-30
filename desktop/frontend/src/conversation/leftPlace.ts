import type { KeptFolds } from "../components/conversation/keptFolds";
import type { ChatView } from "../store/settings";

/** Where the reader was in a tab's chat when it went out of view, scrolled up. */
export interface LeftPlace {
  sessionId: string;
  /** The row at the top of the screen, the entry it starts with, and how far down it was at no zoom. */
  row: string;
  entry: string;
  top: number;
  /** The rows' heights then, at no zoom: with guesses the chat could be too short to be there. */
  heights: ReadonlyMap<string, number>;
  /** The newest entry then: what's after it came in since. */
  newest?: string;
  view: ChatView;
  /** The steps and thoughts they had open, which the rows' heights turn on. */
  folds: KeptFolds;
}

const KEPT = 50;
const places = new Map<string, LeftPlace>();

export function leftPlace(tab: string, sessionId: string): LeftPlace | undefined {
  const place = places.get(tab);
  return place?.sessionId === sessionId ? place : undefined;
}

/** Null for a reader who left from the end: the chat opens there again. */
export function keepLeftPlace(tab: string, place: LeftPlace | null): void {
  places.delete(tab);
  if (!place) return;
  places.set(tab, place);
  for (const oldest of places.keys()) {
    if (places.size <= KEPT) break;
    places.delete(oldest);
  }
}
