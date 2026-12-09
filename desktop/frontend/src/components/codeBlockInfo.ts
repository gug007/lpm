const PLAIN_TEXT_LANGS = new Set(["", "text", "txt", "plain", "plaintext"]);
const PROSE_LANGS = new Set([...PLAIN_TEXT_LANGS, "markdown", "md"]);

// A fence with no language, or a text one, holds plain words, which read aloud reads.
export const isPlainTextLang = (lang: string) => PLAIN_TEXT_LANGS.has(lang.toLowerCase());
// A prose fence holds words (an agent's draft of a reply, a quoted message), which wrap.
export const isProseLang = (lang: string) => PROSE_LANGS.has(lang.toLowerCase());

// The file a code block shows lines of, as the fence names it, and where in it.
export interface CodeFile {
  raw: string;
  line: number;
  col: number;
}

interface CodeInfo {
  lang: string;
  file?: CodeFile;
}

const POSITION_RE = /^(.*?)(?::(\d+)(?::(\d+))?|#L(\d+))?$/;
const FILE_RE = /^[^\s:]*[\w-]\.[A-Za-z]\w{0,9}$/;
const TITLE_RE = /(?:title|file|filename)=["']?([^"'\s]+)/;

function fileOf(text: string): CodeFile | undefined {
  const m = POSITION_RE.exec(text.trim());
  const raw = m?.[1] ?? "";
  if (!FILE_RE.test(raw)) return undefined;
  return { raw, line: Number(m?.[2] ?? m?.[4] ?? 0), col: Number(m?.[3] ?? 0) };
}

const extension = (path: string) => path.slice(path.lastIndexOf(".") + 1);

// A fence's language, and the file it names, as agents write one: on the
// language (`ts:src/auth.ts:40`), in its place (`src/auth.ts`), or after it
// (`ts title="src/auth.ts"`, `ts src/auth.ts`).
export function codeInfo(className: string | undefined, meta: string | undefined): CodeInfo {
  const named = (className ?? "").replace(/^language-/, "");
  const cut = named.indexOf(":");
  if (cut > 0) {
    const file = fileOf(named.slice(cut + 1));
    if (file) return { lang: named.slice(0, cut), file };
  }
  if (/[./]/.test(named)) {
    const file = fileOf(named);
    if (file) return { lang: extension(file.raw), file };
  }
  const said = meta?.trim();
  if (!said) return { lang: named };
  const file = fileOf(TITLE_RE.exec(said)?.[1] ?? said.split(/\s+/)[0]);
  return file ? { lang: named, file } : { lang: named };
}
