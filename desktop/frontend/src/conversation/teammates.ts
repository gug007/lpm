import type { ConversationItem, TeammateMessage, TurnStats } from "./types";

/** A turn starts at it: what the person asked, what teammates sent, or the notice that
 *  work the agent sent to the background is over, which the agent takes up on its own. */
export const startsTurn = (item: ConversationItem | undefined): boolean =>
  item?.kind === "prompt" || item?.kind === "teammate" || (item?.kind === "notice" && item.notice === "background");

/** What the turn that starts at `item` ran on and took. */
export const turnStats = (item: ConversationItem | undefined): TurnStats | undefined =>
  item && "turn" in item ? item.turn : undefined;

// The colors Claude gives teammates, each a theme accent.
const ACCENTS = new Set(["blue", "green", "yellow", "purple", "orange", "cyan", "pink", "red"]);

/** The theme accent a teammate is drawn in: its own color, blue for one the theme lacks. */
export const teammateAccent = (message: TeammateMessage) =>
  message.color && ACCENTS.has(message.color) ? message.color : "blue";

export const teammateName = (message: TeammateMessage) => message.from || "Teammate";

/** Its first words: the line it gave, else the start of what it wrote. */
export const teammateGist = (message: TeammateMessage) => message.summary || message.text || "";
