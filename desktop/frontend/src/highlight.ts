import "./webkitPolyfills";
import {
  createHighlighter,
  type Highlighter,
  type BundledLanguage,
} from "shiki";
import type { CSSProperties } from "react";
import { reportError } from "./diagnostics";
import { basename } from "./path";

export interface Token {
  content: string;
  /** Its colour on a light background, and on a dark one. */
  light?: string;
  dark?: string;
}

const EXT_LANG: Record<string, string> = {
  ts: "typescript",
  tsx: "tsx",
  js: "javascript",
  jsx: "jsx",
  mjs: "javascript",
  cjs: "javascript",
  go: "go",
  py: "python",
  rs: "rust",
  rb: "ruby",
  css: "css",
  scss: "scss",
  html: "html",
  json: "json",
  yaml: "yaml",
  yml: "yaml",
  md: "markdown",
  mdx: "mdx",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  sql: "sql",
  java: "java",
  kt: "kotlin",
  swift: "swift",
  c: "c",
  cpp: "cpp",
  h: "c",
  hpp: "cpp",
  cs: "csharp",
  php: "php",
  toml: "toml",
  xml: "xml",
  vue: "vue",
  svelte: "svelte",
  graphql: "graphql",
  dockerfile: "dockerfile",
  makefile: "makefile",
};

/** Prefixes of unified-diff metadata lines that viewers should skip. */
export const DIFF_META_PREFIXES = [
  "diff --git",
  "index ",
  "new file mode",
  "old mode",
  "new mode",
  "deleted file mode",
  "similarity index",
  "rename from",
  "rename to",
  "--- ",
  "+++ ",
];

export function getLang(path: string): string {
  const name = basename(path).toLowerCase();
  const ext = name.split(".").pop() ?? "";
  return EXT_LANG[ext] ?? "";
}

let hlPromise: Promise<Highlighter | null> | null = null;

function getHL(): Promise<Highlighter | null> {
  if (!hlPromise) {
    hlPromise = createHighlighter({
      themes: ["light-plus", "dark-plus"],
      langs: [],
    }).catch((error) => {
      reportError("highlight.load_failed", error);
      return null;
    });
  }
  return hlPromise;
}


// Shiki's loadLanguage is not safe to call concurrently for the same language;
// the second caller sees "not loaded" before the first finishes registering,
// triggering a duplicate load that can throw. Dedupe in-flight loads.
const langLoads: Map<string, Promise<boolean>> = new Map();

export async function ensureLang(lang: string): Promise<boolean> {
  const hl = await getHL();
  if (!hl) return false;
  if (hl.getLoadedLanguages().includes(lang)) return true;
  const inflight = langLoads.get(lang);
  if (inflight) return inflight;
  // loadLanguage throws synchronously for a name Shiki doesn't bundle (a
  // ```figure fence), so start it inside the chain for .catch to see it.
  const load = Promise.resolve()
    .then(() => hl.loadLanguage(lang as BundledLanguage))
    .then(() => true)
    .catch(() => false)
    .finally(() => langLoads.delete(lang));
  langLoads.set(lang, load);
  return load;
}

// VS Code's own colours, as the Files screen's editor draws code in: both its
// light and its dark ones, for the background a token lands on to pick from
// (`.code-token` in globals.css). A chat on a dark terminal theme in a light
// app is dark, and a theme switch needs no new tokens.
export async function tokenizeLines(
  code: string,
  lang: string,
): Promise<Token[][]> {
  const hl = await getHL();
  if (!hl) return [];
  return hl
    .codeToTokensWithThemes(code, {
      lang: lang as BundledLanguage,
      themes: { light: "light-plus", dark: "dark-plus" },
    })
    .map((line) =>
      line.map((t) => ({ content: t.content, light: t.variants.light?.color, dark: t.variants.dark?.color })),
    );
}

/** The style that colours `token` for the background it's on. */
export function tokenStyle(token: Token): CSSProperties | undefined {
  if (!token.light && !token.dark) return undefined;
  return { "--code-light": token.light, "--code-dark": token.dark } as CSSProperties;
}
