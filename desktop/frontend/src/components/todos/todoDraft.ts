import type { ComposerValue } from "../InputComposer";

export interface TodoDraft {
  value: ComposerValue;
  project: string;
  nextOn: string;
}

// What the To-dos page's box holds until it's added or cleared, so leaving the
// page and coming back doesn't lose it.
let draft: TodoDraft | null = null;

export const keptTodoDraft = (): TodoDraft | null => draft;

// A picture still being saved has no file to come back to.
export function keepTodoDraft({ value, ...rest }: TodoDraft): void {
  const empty = !value.text.trim() && value.images.length === 0;
  draft = empty ? null : { ...rest, value: { ...value, pending: false } };
}

export function dropTodoDraft(): void {
  draft = null;
}
