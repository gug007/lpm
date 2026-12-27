// The words selected in a prompt for Refine to rewrite on their own, with the
// text on both sides, which stays as it is.
export interface PromptPart {
  before: string;
  text: string;
  after: string;
}

const IMAGE_TOKEN = /\[Image #\d+\]/g;

/** `value` from `start` to `end`, without the blanks at its edges. Null when no words are in it. */
export function promptPart(value: string, start: number, end: number): PromptPart | null {
  const picked = value.slice(start, end);
  const text = picked.trim();
  if (wordCount(text) === 0) return null;
  const from = start + picked.indexOf(text);
  return { before: value.slice(0, from), text, after: value.slice(from + text.length) };
}

export function wordCount(text: string): number {
  return text.replace(IMAGE_TOKEN, " ").split(/\s+/).filter(Boolean).length;
}

export const withPart = (part: PromptPart, text: string) => part.before + text + part.after;

/** The same words in the prompt as it reads now, whatever changed around them. Null once they are gone. */
export function findPart(value: string, part: PromptPart): PromptPart | null {
  const at = value.startsWith(part.before + part.text) ? part.before.length : value.indexOf(part.text);
  return at === -1 ? null : promptPart(value, at, at + part.text.length);
}

/** Tells the AI it has a piece of a prompt, which has to fit back in its place. */
export function partNote({ before, text, after }: PromptPart): string {
  return (
    "\n\nThe text is one part of a longer prompt and goes back in its place. Return only that part, rewritten so it " +
    "still reads on from what is before it and into what is after it. The whole prompt, for context only:\n" +
    `<prompt>\n${before}<part>${text}</part>${after}\n</prompt>`
  );
}
