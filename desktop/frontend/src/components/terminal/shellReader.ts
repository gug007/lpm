interface Heredoc {
  word: string;
  dash: boolean;
}

const HEREDOC = /^<<(-?)\s*(?:'([^']+)'|"([^"]+)"|\\?([A-Za-z_][\w.-]*))/;
const OPERATOR_END = /(?:&&|\|&?)\s*$/;
// `python3 -c "`, `node -e '`: the quote holds code, where a line break counts.
const CODE_FLAG = /\s-(?:[a-z]*[ce]|-eval)[\s=]*$/i;

// Reads a command line by line to tell where it ends: an open quote or bracket,
// a heredoc, and a trailing `\`, `&&` or `|` each carry it onto the next line.
export class ShellReader {
  /** The command as it should run. */
  text = "";
  /** The same without heredoc bodies, which are data rather than shell. */
  code = "";
  /** What goes before the next line: the break itself where it means something. */
  glue = "";
  private stack: string[] = [];
  private heredocs: Heredoc[] = [];
  private codeQuote = false;

  get heredoc(): string | null {
    return this.heredocs[0]?.word ?? null;
  }

  /** Whether the command is left hanging on an operator with nothing after it. */
  get dangling(): boolean {
    return OPERATOR_END.test(this.code);
  }

  /** Adds the next line; true while the command carries on after it. */
  push(line: string): boolean {
    const doc = this.heredocs[0];
    if (doc) {
      const ends = (doc.dash ? line.trimStart() : line) === doc.word;
      this.text += `\n${ends ? doc.word : line}`;
      if (ends) this.heredocs.shift();
      return this.heredocs.length > 0 || this.stack.length > 0 || this.dangling;
    }
    const glue = this.glue;
    let { code, continued } = this.read(glue === " " ? line.trimStart() : line);
    let more = true;
    if (this.heredocs.length > 0) this.glue = "\n";
    else if (continued) {
      const quoted = this.stack.at(-1) === '"';
      code = quoted ? code.slice(0, -1) : code.slice(0, -1).trimEnd();
      this.glue = quoted ? "" : " ";
    } else if (this.stack.length > 0) this.glue = "\n";
    else {
      this.glue = " ";
      more = OPERATOR_END.test(code);
    }
    this.text += glue + code;
    this.code += glue + code;
    return more;
  }

  /** What a line break after `line` would mean: `exact` where it changes what
   *  the command does (a heredoc, quoted code), `text` inside any other quote,
   *  and `shell` where it would end a command. */
  breakAfter(line: string): "exact" | "text" | "shell" {
    const copy = new ShellReader();
    copy.code = this.code;
    copy.glue = this.glue;
    copy.stack = [...this.stack];
    copy.heredocs = [...this.heredocs];
    copy.codeQuote = this.codeQuote;
    copy.push(line);
    const top = copy.stack.at(-1);
    const quoted = top === "'" || top === '"';
    if (copy.heredocs.length > 0 || (quoted && copy.codeQuote)) return "exact";
    return quoted ? "text" : "shell";
  }

  private read(src: string): { code: string; continued: boolean } {
    const { stack } = this;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      const top = stack.at(-1);
      if (top === "'") {
        if (c === "'") stack.pop();
      } else if (c === "\\") {
        if (i === src.length - 1) return { code: src, continued: true };
        i++;
      } else if (top === '"') {
        if (c === '"') stack.pop();
        else if (c === "`") stack.push(c);
        else if (c === "$" && src[i + 1] === "(") {
          stack.push("(");
          i++;
        }
      } else if (c === "'" || c === '"') {
        this.codeQuote = CODE_FLAG.test(this.code + this.glue + src.slice(0, i));
        stack.push(c);
      } else if (c === "(" || c === "{") stack.push(c);
      else if (c === "`") {
        if (top === "`") stack.pop();
        else stack.push(c);
      } else if ((c === ")" && top === "(") || (c === "}" && top === "{")) stack.pop();
      else if (c === "#" && (i === 0 || /\s/.test(src[i - 1]))) {
        return { code: src.slice(0, i).trimEnd(), continued: false };
      } else if (src.startsWith("<<<", i)) i += 2;
      else if (src.startsWith("<<", i)) {
        const doc = HEREDOC.exec(src.slice(i));
        if (doc) this.heredocs.push({ word: doc[2] ?? doc[3] ?? doc[4], dash: doc[1] === "-" });
        i += (doc?.[0].length ?? 2) - 1;
      }
    }
    return { code: src, continued: false };
  }
}
