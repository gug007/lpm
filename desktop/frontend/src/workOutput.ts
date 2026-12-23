import { isFailureLine } from "./checkLog";

export const WORK_OUTPUT = "work-output";

// The end of what a command of `lpm exec` printed, as workoutput.rs keeps it.
export interface WorkOutput {
  text: string;
  // Null while it runs. Without a `code` it was stopped or cut off.
  ended: { ranMs: number; code: number | null } | null;
}

export type Tone = "failed" | "passed" | "plain";

const PASSED = /^\s*(✓|✔|√|PASS\b)|\.\.\. ok$/;

function toneOf(line: string): Tone {
  if (isFailureLine(line)) return "failed";
  return PASSED.test(line) ? "passed" : "plain";
}

// `text` in as few pieces as its colors allow: it is drawn again as more comes.
export function outputPieces(text: string): { tone: Tone; text: string }[] {
  const pieces: { tone: Tone; lines: string[] }[] = [];
  for (const line of text.replace(/\n+$/, "").split("\n")) {
    const last = pieces[pieces.length - 1];
    const tone = line === "" && last ? last.tone : toneOf(line);
    if (last?.tone === tone) last.lines.push(line);
    else pieces.push({ tone, lines: [line] });
  }
  return pieces.map(({ tone, lines }) => ({ tone, text: lines.join("\n") }));
}
