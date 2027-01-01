// Whether a stop ends a sentence, or belongs to an abbreviation, an initial or
// a list's number. A voice pauses wherever a sentence is cut, so "Dr. Smith"
// taken apart is heard; two sentences left together aren't.

// Something always follows these.
const LEADS_ON = /(?:^|[^\p{L}\p{N}])(?:[Ee]\.g|[Ii]\.e|[Cc]f|[Vv]s|[Aa]pprox|[Ii]ncl|[Ee]xcl|et al|Dr|Mrs?|Ms|Prof|St|\p{L})$/u;
// These can end a sentence too: one goes on only where no capital follows.
const MAY_END = /(?:^|[^\p{L}\p{N}])(?:etc|[Ii]nc|Ltd|Corp|Co|Jr|Sr|[Ee]st|[Mm]in|[Mm]ax|[Ss]ec|[Dd]ept)$/u;
const BEFORE_NUMBER = /(?:^|[^\p{L}\p{N}])(?:[Nn]os?|pp?|[Vv]ol|[Cc]h|[Ss]ec|[Vv]er|[Ff]igs?|[Ee]qs?)$/u;
const LIST_NUMBER = /^\s*["'“‘([]*\d{1,3}$/;

// Longer than any of the above, with the character before it.
const LONGEST = 12;

/**
 * Whether the stop at `at` ends the sentence that began at `start`. `after` is
 * where what's said next begins, past the stop and the space after it.
 */
export function endsSentence(text: string, start: number, at: number, after: number): boolean {
  if (text[at] !== "." || text[at + 1] === ".") return true;
  const before = text.slice(Math.max(start, at - LONGEST), at);
  if (LIST_NUMBER.test(before) || LEADS_ON.test(before)) return false;
  const next = /^["'“‘([]*(.)/u.exec(text.slice(after, after + 8))?.[1] ?? "";
  if (/\p{N}/u.test(next) && BEFORE_NUMBER.test(before)) return false;
  return /\p{Lu}/u.test(next) || !MAY_END.test(before);
}
