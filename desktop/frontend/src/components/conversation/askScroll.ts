const FEW_LINES = 6;
const LINE_CHARS = 80;

/** A box that scrolls on its own, as tall as its place gives it. */
export const SCROLLS = "max-h-[min(50vh,28rem)] min-h-0 overflow-y-auto";
/** The same on a narrow card: six lines of code over the bar for the rest. */
export const SCROLLS_COMPACT = "max-h-[126px] min-h-0 overflow-y-auto";

/** The room what a question is about, `text`, keeps. Where the question gets
 *  little, a long one gives it up, down to a few lines; a short one always
 *  shows whole. */
export function askRoom(text: string): string {
  const lines = text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / LINE_CHARS)), 0);
  return lines > FEW_LINES ? "min-h-24" : "shrink-0";
}
