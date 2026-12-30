import { keptRequests } from "./keptRequests";

export interface FindIntent {
  query: string;
  item?: string;
}

// What to find in a conversation once its chat opens: the words a search across
// the project's chats found it by, and the entry whose line was picked, by
// session id.
export const findIntents = keptRequests<FindIntent>();
