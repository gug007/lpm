import { createFlagStore } from "./flagStore";

// The agent tabs whose newest reply ends on a question to the reader, as their
// Conversation view last read it, so the composer, which isn't inside the view,
// can say it takes the answer. Keyed by the tab's lasting id.
const asked = createFlagStore();

export const setConversationAsked = asked.set;
export const useConversationAsked = asked.useFlag;
