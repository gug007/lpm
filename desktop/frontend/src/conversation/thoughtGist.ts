import { plainText } from "./plainText";
import type { ToolItem } from "./types";

const MAX_CHARS = 140;
const TITLE_RE = /^\s*(?:#{1,6}\s+(.+)|\*\*([^*\n]+)\*\*|__([^_\n]+)__)\s*$/;

// A thought in its first sentence, to read beside its time: the title it opens
// with when it has one, as a summarised thought does, or else its first sentence.
export function thoughtGist(thinking: string | undefined): string | undefined {
  const first = thinking && firstParagraph(thinking);
  if (!first) return undefined;
  const title = TITLE_RE.exec(first.split("\n")[0]);
  const words = title ? plainText(title[1] ?? title[2] ?? title[3]) : plainText(first);
  const sentence = (/^.+?[.!?](?=\s|$)/.exec(words)?.[0] ?? words).replace(/[.:]$/, "");
  if (!sentence) return undefined;
  if (sentence.length <= MAX_CHARS) return sentence;
  const cut = sentence.slice(0, MAX_CHARS);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : MAX_CHARS).trimEnd()}…`;
}

function firstParagraph(text: string): string | undefined {
  const start = text.search(/\S/);
  if (start === -1) return undefined;
  const rest = text.slice(start);
  const end = rest.search(/\n\s*\n/);
  return (end === -1 ? rest : rest.slice(0, end)).trimEnd();
}

// A thought's entry keeps its identity until its words change, so its gist is
// worked out once for the lines it joins and the line it's drawn on.
const gists = new WeakMap<ToolItem, string | null>();
export function thoughtGistOf(item: ToolItem): string | undefined {
  let gist = gists.get(item);
  if (gist === undefined) {
    gist = thoughtGist(item.thinking) ?? null;
    gists.set(item, gist);
  }
  return gist ?? undefined;
}
