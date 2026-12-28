// A finished reply that ends on a question to the reader, and the answers it
// offers when they can be told from its words: yes or no, or the two ways it
// names ("Should I push it now, or wait for review?"), also when it offers with
// the bare verb ("Push it?"). Shared with lpm Link's ClosingQuestion so the
// phone offers the same answers.
import { capitalized } from "../speech";

export interface ClosingQuestion {
  question: string;
  /** Two answers to send as they are, or none when the reader has to write one. */
  options: string[];
}

const LEAD = /^(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:do you want me to|would you like me to|want me to|should i|shall i|should we|shall we|do you want to|would you like to|do you want|would you like|do you prefer|would you prefer|prefer|i can|we can)\s+/i;
const YES_NO = /^(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:should|shall|do|does|did|can|could|would|will|is|are|was|were|want|may|have|has|ready|ok(?:ay)?)\b/i;
const WH = /\b(?:which|what|how|where|when|who|whom|whose|why)\b/i;
const OFFER = /^(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:do you want me to|would you like me to|want me to|should i|shall i|should we|shall we)\s+(?=\S{2})/i;
// What an agent offers to do. Verbs that ask the reader for something (send,
// tell, pick, name) are left out: yes or no wouldn't answer them.
const VERBS =
  "add|apply|archive|build|bump|check|clean|close|commit|continue|convert|copy|create|delete|deploy|disable|draft|drop|enable|expand|extend|extract|finish|fit|fix|generate|go|implement|include|install|investigate|keep|leave|make|merge|migrate|move|open|patch|proceed|publish|push|rebase|refactor|remove|rename|replace|reset|restart|restore|retry|revert|rewrite|roll|run|save|score|ship|simplify|skip|split|squash|start|stash|stop|swap|switch|tackle|test|tidy|trim|try|turn|undo|update|upgrade|use|verify|wait|wire|write";
const OFFERS_TO = new RegExp(`^(?:(?:so|ok(?:ay)?|now|then|also),?\\s+)?(?=(?:re-?)?(?:${VERBS})\\b)`, "i");
// Asks the reader for something said or sent, which yes or no wouldn't answer.
const ASKS =
  /^(?:(?:so|ok(?:ay)?|now|then),?\s+)?(?:can|could|would|will)\s+you\s+(?:please\s+)?(?:tell|share|paste|send|give|show|provide|describe|explain|clarify|specify|name|pick|choose|list|say|point|upload|attach|let me know)\b/i;
// A second question rather than the second way: "or is it fine as it is?".
const ASKS_AGAIN = /^(?:which|what|how|where|when|who|whom|whose|why|is|are|was|were|does|did|can|could|would|will|should|shall|do\s+(?:i|you|we|they))\b/i;
const MAX_WORDS = 7;
const MAX_CHARS = 400;

export function closingQuestion(text: string): ClosingQuestion | null {
  const blocks = text.trim().split(/\n\s*\n/);
  const last = blocks.at(-1)?.trim() ?? "";
  if (!last || last.length > MAX_CHARS || /^(?:[-*+]\s|[>#|]|\d+[.)]\s|```)/.test(last)) return null;
  const words = plain(last);
  if (!words.endsWith("?")) return null;
  const question = words.split(/(?<=[.!?])(?<!\b(?:e\.g|i\.e|vs)\.)\s+(?=\S)/i).at(-1) ?? words;
  const afterList = blocks.length > 1 && /^\s*(?:[-*+]|\d+[.)])\s/m.test(blocks.at(-2) ?? "");
  return { question, options: afterList ? [] : optionsOf(question) };
}

/** The question in fewer words, where the reply already asks it whole: what the
 *  agent offers to do, "Push it?" for "Should I push it?". */
export function shortQuestion(question: string): string {
  return capitalized(question.replace(OFFER, ""));
}

function optionsOf(question: string): string[] {
  const body = question.slice(0, -1).trim();
  const ors = body.split(/,?\s+or\s+/i);
  if (ors.length === 2) {
    const [first, last] = ors.map((part) => part.trim());
    if (/^not$/i.test(last)) return yesNo(first);
    const second = last.replace(OFFER, "");
    const lead = first.match(LEAD) ?? first.match(OFFERS_TO);
    const a = lead ? first.slice(lead[0].length) : "";
    return a && fits(a) && fits(second) && !WH.test(a) && !ASKS_AGAIN.test(second) ? [capital(a), capital(second)] : [];
  }
  return ors.length === 1 ? yesNo(body) : [];
}

const yesNo = (body: string) =>
  (YES_NO.test(body) || OFFERS_TO.test(body)) && !ASKS.test(body) && !WH.test(body) ? ["Yes", "No"] : [];

const fits = (part: string) =>
  part.length > 0 &&
  !part.includes(",") &&
  part.split("(").length === part.split(")").length &&
  part.split(/\s+/).length <= MAX_WORDS;

const capital = (part: string) => part.charAt(0).toUpperCase() + part.slice(1).replace(/[.,;:]+$/, "");

// The words as read: no emphasis marks or code ticks, links as their text.
function plain(markdown: string): string {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|\*|`)(?=\S)([^]*?\S)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
}
