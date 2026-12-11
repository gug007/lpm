// A finished reply that ends on a question to the reader, and the answers it
// offers when they can be told from its words: yes or no, or the two ways it
// names ("Should I push it now, or wait for review?"). Shared with lpm Link's
// ClosingQuestion so the phone offers the same answers.
export interface ClosingQuestion {
  question: string;
  /** Two answers to send as they are, or none when the reader has to write one. */
  options: string[];
}

const LEAD = /^(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:do you want me to|would you like me to|want me to|should i|shall i|should we|shall we|do you want to|would you like to|do you want|would you like|do you prefer|would you prefer|prefer|i can|we can)\s+/i;
const YES_NO = /^(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:should|shall|do|does|did|can|could|would|will|is|are|was|were|want|may|have|has|ready|ok(?:ay)?)\b/i;
const WH = /\b(?:which|what|how|where|when|who|whom|whose|why)\b/i;
const OFFER = /^(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:do you want me to|would you like me to|want me to|should i|shall i|should we|shall we)\s+(?=\S{2})/i;
const MAX_WORDS = 7;
const MAX_CHARS = 400;

export function closingQuestion(text: string): ClosingQuestion | null {
  const blocks = text.trim().split(/\n\s*\n/);
  const last = blocks.at(-1)?.trim() ?? "";
  if (!last || last.length > MAX_CHARS || /^(?:[-*+>#|]|\d+[.)]\s|```)/.test(last)) return null;
  const words = plain(last);
  if (!words.endsWith("?")) return null;
  const question = words.split(/(?<=[.!?])\s+(?=\S)/).at(-1) ?? words;
  const afterList = blocks.length > 1 && /^\s*(?:[-*+]|\d+[.)])\s/m.test(blocks.at(-2) ?? "");
  return { question, options: afterList ? [] : optionsOf(question) };
}

/** The question in fewer words, where the reply already asks it whole: what the
 *  agent offers to do, "Push it?" for "Should I push it?". */
export function shortQuestion(question: string): string {
  const rest = question.replace(OFFER, "");
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

function optionsOf(question: string): string[] {
  const body = question.slice(0, -1).trim();
  const ors = body.split(/,?\s+or\s+/i);
  if (ors.length === 2) {
    const [first, second] = ors.map((part) => part.trim());
    if (/^not$/i.test(second)) return yesNo(first);
    const lead = first.match(LEAD);
    const a = lead ? first.slice(lead[0].length) : "";
    return a && fits(a) && fits(second) && !WH.test(a) ? [capital(a), capital(second)] : [];
  }
  return ors.length === 1 ? yesNo(body) : [];
}

const yesNo = (body: string) => (YES_NO.test(body) && !WH.test(body) ? ["Yes", "No"] : []);

const fits = (part: string) => part.length > 0 && !part.includes(",") && part.split(/\s+/).length <= MAX_WORDS;

const capital = (part: string) => part.charAt(0).toUpperCase() + part.slice(1).replace(/[.,;:]+$/, "");

// The words as read: no emphasis marks or code ticks, links as their text.
function plain(markdown: string): string {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|\*|`)(?=\S)([^]*?\S)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
}
