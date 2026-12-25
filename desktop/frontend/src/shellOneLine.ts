/** A command with its lines joined into the one shell line it is kept as. A
 *  continued line loses the backslash that continued it, and the line break a
 *  copied command ends with goes. Answers with where `caret` lands in it. */
export function shellOneLine(text: string, caret = text.length): { line: string; caret: number } {
  const line = joined(text).trimEnd();
  return { line, caret: Math.min(line.length, joined(text.slice(0, caret)).length) };
}

function joined(text: string): string {
  return text.replace(/[ \t]*\\\r?\n[ \t]*/g, " ").replace(/[ \t]*[\r\n]+[ \t]*/g, " ");
}
