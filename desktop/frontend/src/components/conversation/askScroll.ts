const FEW_LINES = 6;
const LINE_CHARS = 80;

/** What a question is about, `text`, in a box that scrolls on its own so the
 *  answers under it stay in view. Where the question gets little room, a long
 *  one gives it up, down to a few lines; a short one always shows whole. */
export function askScroll(text: string): string {
  const lines = text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / LINE_CHARS)), 0);
  return `max-h-[min(50vh,28rem)] overflow-y-auto ${lines > FEW_LINES ? "min-h-24" : "shrink-0"}`;
}
