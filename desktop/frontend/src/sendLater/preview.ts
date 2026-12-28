import { findChips, type ChipSpec } from "../components/composerChips";
import { typedMessage } from "../conversation/agentsTray";

export type PromptPart =
  | { kind: "text"; text: string }
  | { kind: "image"; token: string }
  | { kind: "chip"; spec: ChipSpec };

const IMAGE = /\[Image #(\d+)\]/;
const NOTHING_SAVED = { projects: new Map(), saved: new Map() };

function wordsAndImages(text: string): PromptPart[] {
  return text
    .split(IMAGE)
    .map((part, i): PromptPart => (i % 2 === 1 ? { kind: "image", token: part } : { kind: "text", text: part }))
    .filter((part) => part.kind !== "text" || part.text !== "");
}

// A waiting prompt as it was written: its words, with what it carries (captured
// logs, a diff, a commit, a picture) in the places it was put.
export function promptParts(text: string): PromptPart[] {
  const out: PromptPart[] = [];
  let at = 0;
  for (const { start, end, spec } of findChips(text, NOTHING_SAVED)) {
    out.push(...wordsAndImages(text.slice(at, start)), { kind: "chip", spec });
    at = end;
  }
  out.push(...wordsAndImages(text.slice(at)));
  return out;
}

// A prompt as a one-line label: image chips dropped, what it carries named
// rather than spelled out, whitespace collapsed; one for an agent at work as it
// was written.
export function promptPreview(text: string, max = 80): string {
  const plain = promptParts(typedMessage(text))
    .map((part) => (part.kind === "text" ? part.text : part.kind === "chip" ? ` ${part.spec.label} ` : " "))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return "Image";
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}
