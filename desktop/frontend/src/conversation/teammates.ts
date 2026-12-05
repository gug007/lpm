import type { ConversationItem, PromptItem, TeammateItem, TeammateMessage } from "./types";

/** An entry a turn starts at: what the person asked, or what teammates sent. */
export const opensTurn = (item: ConversationItem | undefined): item is PromptItem | TeammateItem =>
  item?.kind === "prompt" || item?.kind === "teammate";

/** A turn starts at it: an entry that opens one, or the notice that work the
 *  agent sent to the background is over, which the agent takes up on its own. */
export const startsTurn = (item: ConversationItem | undefined): boolean =>
  opensTurn(item) || (item?.kind === "notice" && item.notice === "background");

// The colors Claude gives teammates, each a theme accent.
const ACCENTS = new Set(["blue", "green", "yellow", "purple", "orange", "cyan", "pink", "red"]);

/** The theme accent a teammate is drawn in: its own color, blue for one the theme lacks. */
export const teammateAccent = (message: TeammateMessage) =>
  message.color && ACCENTS.has(message.color) ? message.color : "blue";

export const teammateName = (message: TeammateMessage) => message.from || "Teammate";

/** Its first words: the line it gave, else the start of what it wrote. */
export const teammateGist = (message: TeammateMessage) => message.summary || message.text || "";
