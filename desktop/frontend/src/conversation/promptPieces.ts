import { CHIP_KINDS, findChips, type ChipContext, type ChipSpec } from "../components/composerChips";

// A sent prompt read back into what it was made of: the words, a slash command
// leading them, fenced code, lines quoted from a reply, and the mentions the
// composer showed as chips.
export type PromptPiece =
  | { kind: "text"; text: string }
  | { kind: "command"; name: string }
  | { kind: "code"; lang: string; code: string }
  | { kind: "quote"; text: string }
  | { kind: "chip"; text: string; spec: ChipSpec };

interface Span {
  start: number;
  end: number;
  piece: PromptPiece;
}

const FENCE_RE = /^ {0,3}(`{3,}|~{3,})([^`\n]*)$/;
export const COMMAND_RE = /^\/[A-Za-z][\w:.-]*(?=\s|$)/;
const QUOTE_RE = /^ {0,3}>/;

const block = (piece: PromptPiece) => piece.kind === "code" || piece.kind === "quote";

function lines(text: string): { start: number; text: string }[] {
  const out: { start: number; text: string }[] = [];
  let start = 0;
  for (const line of text.split("\n")) {
    out.push({ start, text: line });
    start += line.length + 1;
  }
  return out;
}

const closing = (fence: string) => new RegExp(`^ {0,3}${fence[0] === "`" ? "`" : "~"}{${fence.length},}\\s*$`);

// Fenced code outside `skip`, closed by a fence of its own kind; an unclosed
// fence is words.
function fences(text: string, skip: Span[]): Span[] {
  const all = lines(text);
  const out: Span[] = [];
  const skipped = (at: number) => skip.some((s) => at >= s.start && at < s.end);
  for (let i = 0; i < all.length; i++) {
    const open = skipped(all[i].start) ? null : FENCE_RE.exec(all[i].text);
    if (!open) continue;
    const closes = closing(open[1]);
    const close = all.findIndex((line, j) => j > i && closes.test(line.text));
    if (close === -1 || skipped(all[close].start)) continue;
    const last = all[close];
    const end = Math.min(text.length, last.start + last.text.length + 1);
    const code = all
      .slice(i + 1, close)
      .map((line) => line.text)
      .join("\n");
    out.push({ start: all[i].start, end, piece: { kind: "code", lang: open[2].trim().split(/\s+/)[0] ?? "", code } });
    i = close;
  }
  return out;
}

// The words of `text` from `from` to `to`, between the other pieces: runs of
// quoted lines come apart from the rest. A ">" after a command or a chip starts
// no line, so it quotes nothing.
function words(text: string, from: number, to?: number): PromptPiece[] {
  const midLine = from > 0 && text[from - 1] !== "\n";
  const out: PromptPiece[] = [];
  let run: string[] = [];
  let quoting = false;
  const flush = () => {
    if (run.length === 0) return;
    const joined = run.join("\n");
    out.push(quoting ? { kind: "quote", text: joined } : { kind: "text", text: joined });
    run = [];
  };
  for (const [i, line] of text.slice(from, to).split("\n").entries()) {
    const quoted = QUOTE_RE.test(line) && !(i === 0 && midLine);
    if (quoted !== quoting) {
      flush();
      quoting = quoted;
    }
    run.push(quoted ? line.replace(/^ {0,3}> ?/, "") : line);
  }
  flush();
  return out;
}

// Blank lines beside a block are the block's own margin.
function tidy(pieces: PromptPiece[]): PromptPiece[] {
  const out: PromptPiece[] = [];
  pieces.forEach((piece, i) => {
    if (piece.kind !== "text") {
      out.push(piece);
      return;
    }
    let text = piece.text;
    if (i > 0 && block(pieces[i - 1])) text = text.replace(/^\n+/, "");
    if (i < pieces.length - 1 && block(pieces[i + 1])) text = text.replace(/\n+$/, "");
    if (text) out.push({ kind: "text", text });
  });
  return out;
}

/** The start of a prompt too long for the list, `text`, with the block it was cut
 *  inside put back or closed, so it's drawn as that block until the rest is
 *  read; null when it was cut in the words. `saved` holds the composer's chips. */
export function closeCut(text: string, saved: Iterable<string>): string | null {
  const start = text.slice(0, -1);
  for (const chip of saved) {
    const at = start.indexOf(chip.slice(0, 200));
    if (at !== -1 && chip.startsWith(start.slice(at))) return start.slice(0, at) + chip;
  }
  let open = "";
  for (const line of start.split("\n")) {
    if (open) open = closing(open).test(line) ? "" : open;
    else open = FENCE_RE.exec(line)?.[1] ?? "";
  }
  return open ? `${start}\n${open}` : null;
}

export function promptPieces(text: string, ctx: ChipContext): PromptPiece[] {
  const chips: Span[] = findChips(text, ctx)
    .filter((m) => m.spec.kind !== "quote")
    .map((m) => ({ start: m.start, end: m.end, piece: { kind: "chip", text: text.slice(m.start, m.end), spec: m.spec } }));
  const blocks = chips.filter((c) => c.piece.kind === "chip" && !CHIP_KINDS[c.piece.spec.kind].short);
  const code = fences(text, blocks);
  const inCode = (c: Span) => code.some((f) => c.start < f.end && f.start < c.end);
  const spans = [...blocks, ...code, ...chips.filter((c) => !blocks.includes(c) && !inCode(c))].sort(
    (a, b) => a.start - b.start,
  );

  const pieces: PromptPiece[] = [];
  let at = 0;
  const command = COMMAND_RE.exec(text);
  if (command && !spans.some((s) => s.start === 0)) {
    pieces.push({ kind: "command", name: command[0] });
    at = command[0].length;
  }
  for (const span of spans) {
    if (span.start < at) continue;
    if (span.start > at) pieces.push(...words(text, at, span.start));
    pieces.push(span.piece);
    at = span.end;
  }
  if (at < text.length) pieces.push(...words(text, at));
  return tidy(pieces);
}
