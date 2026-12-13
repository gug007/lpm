export type CodeLang = "bash" | "json" | "toml" | "plain";

type Tone = "comment" | "string" | "var" | "keyword" | "number" | "key" | "punct" | "section";

export type Token = { text: string; tone?: Tone };

export const TONE_CLASS: Record<Tone, string> = {
  comment: "text-gray-500 italic dark:text-gray-400",
  string: "text-emerald-700 dark:text-emerald-300",
  var: "text-sky-700 dark:text-sky-300",
  keyword: "text-violet-700 dark:text-violet-300",
  number: "text-amber-700 dark:text-amber-300",
  key: "text-blue-700 dark:text-blue-300",
  punct: "text-gray-500 dark:text-gray-400",
  section: "font-semibold text-violet-700 dark:text-violet-300",
};

const BASH_KEYWORDS = new Set([
  "if",
  "then",
  "else",
  "elif",
  "fi",
  "for",
  "in",
  "do",
  "done",
  "case",
  "esac",
  "while",
]);

const BASH_TOKEN =
  /('[^']*'?)|("(?:\\.|[^"\\])*"?)|(\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*|\$[0-9#?@*$!])|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(\b\d+\b)/g;

const JSON_TOKEN =
  /("(?:\\.|[^"\\])*")(\s*:)?|(-?\b\d+(?:\.\d+)?\b)|(\btrue\b|\bfalse\b|\bnull\b)|([{}[\],:])/g;

const TOML_TOKEN = /("(?:\\.|[^"\\])*")|(\btrue\b|\bfalse\b)|(-?\b\d+(?:\.\d+)?\b)|([[\],=])/g;

function scan(
  line: string,
  pattern: RegExp,
  toneOf: (match: RegExpExecArray) => Token[],
  out: Token[],
) {
  let last = 0;
  pattern.lastIndex = 0;
  for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
    if (match.index > last) out.push({ text: line.slice(last, match.index) });
    out.push(...toneOf(match));
    last = match.index + match[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last) });
}

function bashLine(line: string, out: Token[]) {
  if (/^\s*#/.test(line)) {
    out.push({ text: line, tone: "comment" });
    return;
  }
  let rest = line;
  const assign = /^(\s*)([A-Za-z_][A-Za-z0-9_]*)(\+?=)/.exec(line);
  if (assign) {
    if (assign[1]) out.push({ text: assign[1] });
    out.push({ text: assign[2], tone: "key" }, { text: assign[3], tone: "punct" });
    rest = line.slice(assign[0].length);
  }
  scan(
    rest,
    BASH_TOKEN,
    (m) => {
      if (m[1] || m[2]) return [{ text: m[0], tone: "string" }];
      if (m[3]) return [{ text: m[0], tone: "var" }];
      if (m[4]) return [{ text: m[0], tone: BASH_KEYWORDS.has(m[0]) ? "keyword" : undefined }];
      return [{ text: m[0], tone: "number" }];
    },
    out,
  );
}

function jsonLine(line: string, out: Token[]) {
  scan(
    line,
    JSON_TOKEN,
    (m) => {
      if (m[1]) {
        return m[2]
          ? [
              { text: m[1], tone: "key" },
              { text: m[2], tone: "punct" },
            ]
          : [{ text: m[1], tone: "string" }];
      }
      if (m[3]) return [{ text: m[0], tone: "number" }];
      if (m[4]) return [{ text: m[0], tone: "keyword" }];
      return [{ text: m[0], tone: "punct" }];
    },
    out,
  );
}

function tomlLine(line: string, out: Token[]) {
  if (/^\s*#/.test(line)) {
    out.push({ text: line, tone: "comment" });
    return;
  }
  if (/^\s*\[[^\]]*\]\s*$/.test(line)) {
    out.push({ text: line, tone: "section" });
    return;
  }
  let rest = line;
  const key = /^(\s*)([A-Za-z0-9_.-]+)(\s*=)/.exec(line);
  if (key) {
    if (key[1]) out.push({ text: key[1] });
    out.push({ text: key[2], tone: "key" }, { text: key[3], tone: "punct" });
    rest = line.slice(key[0].length);
  }
  scan(
    rest,
    TOML_TOKEN,
    (m) => {
      if (m[1]) return [{ text: m[0], tone: "string" }];
      if (m[2]) return [{ text: m[0], tone: "keyword" }];
      if (m[3]) return [{ text: m[0], tone: "number" }];
      return [{ text: m[0], tone: "punct" }];
    },
    out,
  );
}

const LINE_TOKENIZERS: Record<Exclude<CodeLang, "plain">, (line: string, out: Token[]) => void> = {
  bash: bashLine,
  json: jsonLine,
  toml: tomlLine,
};

export function tokenize(text: string, lang: CodeLang): Token[] {
  if (lang === "plain") return [{ text }];
  const tokenizeLine = LINE_TOKENIZERS[lang];
  const out: Token[] = [];
  text.split("\n").forEach((line, index) => {
    if (index > 0) out.push({ text: "\n" });
    tokenizeLine(line, out);
  });
  return out;
}
