import type { ConversationPart } from "./types";

type Cut = Pick<ConversationPart, "earlier" | "later">;

/** What a part holds, without the mark where it's cut. */
export function partText({ text, earlier, later }: Pick<ConversationPart, "text"> & Cut): string {
  if (earlier) return text.replace(/^…\n?/, "");
  return later ? text.replace(/\n?…$/, "") : text;
}

/** "28,900 earlier characters aren't shown", or null for a part that's whole. */
export function missingWords({ earlier, later }: Cut): string | null {
  const count = earlier || later;
  if (!count) return null;
  const which = earlier ? "earlier" : "more";
  return `${count.toLocaleString("en-US")} ${which} ${count === 1 ? "character isn't" : "characters aren't"} shown`;
}
