import { COMMAND, LINK } from "./sample-reply";

export type Verdict = "ok" | "broken" | "absent";

export type ClipboardReport = {
  lines: string[];
  // Rows whose line break falls mid-sentence: the wrap the terminal kept.
  midBreaks: Set<number>;
  indented: number;
  marker: boolean;
  command: Verdict;
  // The half of the command a shell would run as a command of its own.
  strayCommand?: string;
  link: Verdict;
};

const MARKER = /^\s*[⏺•]\s/u;
const FENCE = /^\s*```/;
const ENDS_SENTENCE = /[.:!?]$/;

function verdict(text: string, whole: string, start: string): Verdict {
  if (text.includes(whole)) return "ok";
  return text.includes(start) ? "broken" : "absent";
}

// What pasting `text` would give you, judged against the reply on the page.
export function inspectClipboard(text: string): ClipboardReport {
  const lines = text.split("\n");
  const midBreaks = new Set<number>();
  let indented = 0;
  let fenced = false;
  lines.forEach((line, i) => {
    if (FENCE.test(line)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    if (/^ {2,}\S/.test(line)) indented++;
    const next = lines[i + 1];
    const here = line.trim();
    if (here && next?.trim() && !FENCE.test(next) && !ENDS_SENTENCE.test(here)) midBreaks.add(i);
  });

  const command = verdict(text, COMMAND, COMMAND.slice(0, 10));
  const start = lines.findIndex((line) => line.includes(COMMAND.slice(0, 10)));
  const strayCommand = command === "broken" ? lines[start + 1]?.trim() || undefined : undefined;

  return {
    lines,
    midBreaks,
    indented,
    marker: lines.some((line) => MARKER.test(line)),
    command,
    strayCommand,
    link: verdict(text, LINK, LINK.slice(0, 16)),
  };
}
