import { promptPreview } from "../sendLater/preview";
import { readVideoRequest } from "../videoRequest";
import { teammateGist, teammateName } from "./teammates";
import type { ConversationItem } from "./types";

// Markdown as the words it reads as, on one line.
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const NO_WORDS = /^\s*(?:#{1,6}\s|\||[-=*_]{3,}\s*$|<)/;
const SENTENCE_END = /[.!?](?=\s+[^\s\p{Ll}])/u;

/** The first thing a report says, on one line: past its headings and any line
 *  that only leads up to what comes next, up to its first full stop. */
export function firstSentence(markdown: string): string {
  const lines = markdown
    .replace(/```[\s\S]*?(?:```|$)/g, "\n\n")
    .split(/\n/)
    .map((line) => (NO_WORDS.test(line) ? "" : line));
  let lead = "";
  for (let i = 0; i < lines.length; i++) {
    if (!plainText(lines[i])) continue;
    // A paragraph goes on over the lines it was broken at; a list item is its own.
    let said = lines[i];
    while (lines[i + 1]?.trim() && !/^\s*(?:[-*+]|\d+[.)])\s/.test(lines[i + 1])) said += ` ${lines[++i]}`;
    const words = plainText(said);
    const end = SENTENCE_END.exec(words);
    const sentence = end ? words.slice(0, end.index + 1) : words;
    if (!sentence.endsWith(":")) return sentence.replace(/([^.])\.$/, "$1");
    lead ||= sentence;
  }
  return lead;
}

const LABEL_CHARS = 40;

// An entry in a few words: a prompt or answer's start, a step's line.
export function entryLabel(item: ConversationItem): string {
  if (item.kind === "prompt") return promptPreview(readVideoRequest(item.text)?.about || item.text, LABEL_CHARS);
  const text =
    item.kind === "tool"
      ? [item.verb, item.subject].filter(Boolean).join(" ")
      : item.kind === "teammate"
        ? item.messages.map((message) => `${teammateName(message)}: ${plainText(teammateGist(message))}`).join(" · ")
        : plainText(item.text);
  return text.length > LABEL_CHARS ? `${text.slice(0, LABEL_CHARS).trimEnd()}…` : text;
}
