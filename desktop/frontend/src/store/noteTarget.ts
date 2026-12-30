import { keptRequests } from "./keptRequests";

export interface NoteTarget {
  id: string;
  chatId: string;
}

// The note a project's Notes tab is to open at, picked in another project's
// search, by the project whose note it is.
export const noteTargets = keptRequests<NoteTarget>();
