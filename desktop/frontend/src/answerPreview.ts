// More than two lines of any row's width; the row cuts the rest with "…".
const ENOUGH = 240;

const FENCE = /^\s*(```|~~~)/;
const HEADING = /^\s*(#{1,6}\s|(\*\*|__)[^*_]+(\*\*|__):?\s*$)/;
const RULE = /^\s*([-*_]\s*){3,}$|^\s*\|?[\s:|-]+\|[\s:|-]*$/;

function plain(line: string): string {
  return line
    .replace(/^[\s>]*(?:[-*+]\s+|\d+[.)]\s+)?(?:\[[ xX]\]\s+)?/, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=$|[\s).,:;!?])/g, "$1$2")
    .replace(/`+([^`]*)`+/g, "$1")
    .replace(/\s*\|\s*/g, " ")
    .trim();
}

// What an answer says, for a row two lines tall: its headings left out, the
// lines after them joined, without the marks for bold, lists and code. An
// answer that is only a heading shows that.
export function answerPreview(text: string): string {
  const lines = text.split("\n").filter((line) => line.trim() && !FENCE.test(line) && !RULE.test(line));
  const said = lines.filter((line) => !HEADING.test(line));
  let preview = "";
  for (const line of said.length > 0 ? said : lines) {
    const words = plain(line.replace(/^\s*#{1,6}\s+/, ""));
    if (words) preview = preview ? `${preview} ${words}` : words;
    if (preview.length >= ENOUGH) break;
  }
  return preview || text.trim();
}
