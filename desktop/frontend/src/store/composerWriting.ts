import { createFlagStore } from "./flagStore";

// The terminals whose composer holds something unsent, for what makes way for
// it. Drafts change on every keystroke; this only as one starts or empties.
const writing = createFlagStore();

export const setComposerWriting = writing.set;
export const useComposerWriting = writing.useFlag;
