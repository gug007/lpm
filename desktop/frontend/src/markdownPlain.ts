// Markdown as the plain text it says, for a line that shows no formatting. Only
// real marks go: a "#" that opens a line, and "*", "_" or backticks that wrap
// something. The same signs in "#431", "customer_id" or "2 * 3" are the words.

const FENCE = /```[\s\S]*?(```|$)/g;
const RULE = /^[ \t]*([*_])([ \t]*\1){2,}[ \t]*$/gm;
const HEADING = /^[ \t]*#{1,6}([ \t]+|$)/gm;
const QUOTE = /^[ \t]*(>[ \t]?)+/gm;
const STAR_BULLET = /^[ \t]*\*[ \t]+/gm;
const TABLE_ROW = /^[ \t]*\|(.*)\|[ \t]*$/gm;
const TABLE_DIVIDER = /^[\s|:-]*$/;
const LINK = /\[([^\]\n]*)\]\([^)\n]*\)/g;

const CODE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g;
// Stands for a piece of code while the marks around it are read.
const HELD = "\u0000";
const HELD_CODE = /\u0000(\d+)\u0000/g;

// A path or a glob ("src/**/*.ts") has marks on its slashes and dots.
const STARS = /(^|[^\w*/\\.])(\*{1,3})(?=[^\s*/])(.*?[^\s*])\2(?![\w*])/gm;
const UNDERSCORES = /(^|[^\p{L}\p{N}_/\\.$@#-])(_{1,3})(?=[^\s_/])(.*?[^\s_])\2(?!\S?[\p{L}\p{N}_])/gmu;

// "*.ts or *.tsx": one star before a dot is a pattern, not emphasis.
function withoutStars(whole: string, before: string, marks: string, text: string): string {
  return marks === "*" && text.startsWith(".") ? whole : before + text;
}

// "__init__" and "__tests__" are names; bold has more than one word in it, or
// is written with stars.
function withoutUnderscores(whole: string, before: string, marks: string, text: string): string {
  return marks === "__" && /^[\p{L}\p{N}_]+$/u.test(text) ? whole : before + text;
}

/** `read` bounds how much of a long text is worked through, past its code blocks. */
export function markdownToPlain(markdown: string, read = Infinity): string {
  const code: string[] = [];
  return markdown
    .replaceAll(HELD, "")
    .replace(FENCE, " ")
    .slice(0, read)
    .replace(CODE, (_whole, _ticks: string, text: string) => {
      code.push(text);
      return `${HELD}${code.length - 1}${HELD}`;
    })
    .replace(RULE, "")
    .replace(QUOTE, "")
    .replace(HEADING, "")
    .replace(STAR_BULLET, "")
    .replace(TABLE_ROW, (_row, cells: string) =>
      TABLE_DIVIDER.test(cells) ? "" : cells.replaceAll("|", " "),
    )
    .replace(LINK, "$1")
    .replace(STARS, withoutStars)
    .replace(UNDERSCORES, withoutUnderscores)
    .replace(HELD_CODE, (_held, i: string) => code[Number(i)])
    .replace(/\s+/g, " ")
    .trim();
}
