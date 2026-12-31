/** Words a video says, while they show. */
export interface Caption {
  at: number;
  end: number;
  text: string;
}

const TIMES = /^((?:\d+:)?\d+:\d+(?:\.\d+)?)\s+-->\s+((?:\d+:)?\d+:\d+(?:\.\d+)?)/;
const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&lrm;": "", "&rlm;": "" };

const seconds = (stamp: string) => stamp.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);

const plain = (lines: string[]) =>
  lines
    .join(" ")
    .split(/<(?=\S)[^>]*>?/)
    .map((text) => text.replace(/&[a-z]+;/g, (entity) => ENTITIES[entity] ?? entity))
    .join("")
    .replace(/\s+/g, " ")
    .trim();

/** What a WebVTT file shows, in order. */
export function parseCaptions(vtt: string): Caption[] {
  return vtt
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .flatMap((block) => {
      const lines = block.split("\n");
      const timed = lines.findIndex((line) => TIMES.test(line));
      if (timed < 0) return [];
      const [, at, end] = lines[timed].match(TIMES)!;
      const text = plain(lines.slice(timed + 1));
      return text ? [{ at: seconds(at), end: seconds(end), text }] : [];
    });
}

/** What shows at `time`; a line without an end stays until the next. */
export function captionAt(lines: readonly { at: number; end?: number; text: string }[], time: number): string | undefined {
  const line = lines.findLast((l) => l.at <= time);
  return line && (line.end === undefined || time < line.end) ? line.text : undefined;
}

export interface Sentence {
  at: number;
  text: string;
}

const CLOSED = /[.!?…]["'”’)\]]*$|[。！？]["”’」』）]*$/;
// Where one sentence ends and the next begins inside a caption.
const BREAK = /([.!?…]["'”’)\]]*)\s+(?=["'“‘(\[]?[\p{Lu}\p{N}])|([。！？]["”’」』）]*)/gu;
// Words without a full stop still break somewhere to be read.
const LONGEST = 240;

/** The captions' words joined into sentences, each from when it starts: one that
 *  starts inside a caption, from about there. */
export function sentences(captions: readonly Caption[]): Sentence[] {
  const found: Sentence[] = [];
  let open: Sentence | null = null;
  for (const { at, end, text } of captions) {
    let from = 0;
    const cuts = [...text.matchAll(BREAK)].map((m) => m.index + m[0].length).filter((cut) => cut < text.length);
    for (const to of [...cuts, text.length]) {
      const piece = text.slice(from, to).trim();
      const starts: number = at + ((end - at) * from) / text.length;
      from = to;
      if (!piece) continue;
      if (open) open.text += ` ${piece}`;
      else found.push((open = { at: starts, text: piece }));
      if (CLOSED.test(piece) || open.text.length > LONGEST) open = null;
    }
  }
  return found;
}
