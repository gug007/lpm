import { tokenCount } from "./replyMeta";
import type { ConversationUsage } from "./types";

/** Under this much left the meter turns amber: the agent compacts soon. */
export const LOW_CONTEXT = 20;

export const contextLow = (usage: ConversationUsage) => usage.left < LOW_CONTEXT;

// "61k of 200k tokens".
export const contextTokens = (usage: ConversationUsage) =>
  `${tokenCount(usage.used)} of ${tokenCount(usage.window)} tokens`;
