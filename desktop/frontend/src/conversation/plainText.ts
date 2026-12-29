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
