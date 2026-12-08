/** The most next steps a reply offers as buttons. */
export const MAX_NEXT_STEPS = 3;

// Where a step stops saying what it is and starts saying why.
const REST = /\s[—–-]\s|[:;.]\s|\s\(|,\s(?:so|since|because|which)\b/;
const LEAST = 8;

/** A next step in as few words as say it, for its button: "Add tests" of "Add tests: nothing covers `refresh()`". */
export function nextStepLabel(step: string): string {
  const words = step.replace(/`/g, "").trim();
  const at = words.slice(LEAST).search(REST);
  return (at < 0 ? words : words.slice(0, LEAST + at)).replace(/[.:;,]+$/, "");
}
