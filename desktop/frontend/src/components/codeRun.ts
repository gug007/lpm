import { createContext, type ReactNode } from "react";
import { isPlainTextLang, type CodeFile } from "./codeBlockInfo";
import { readsAsCommands } from "./plainCommands";

// What a shell block's Run in terminal does where a project is at hand: with
// none, a block offers Copy alone.
export const CodeRunContext = createContext<((command: string) => void) | null>(null);

// Where a block that names a file can open it at its line: with none, the
// block only says the file's name.
export const CodeOpenContext = createContext<((file: CodeFile) => void) | null>(null);

// A file a block's line names, by its place in the line, and the link that
// opens it around the words that name it.
export interface CodePath {
  start: number;
  end: number;
  link: (words: ReactNode) => ReactNode;
}

// Where the files a block's lines name can open, read from a line as the
// block's language allows: with none, they stay words.
export const CodePathsContext = createContext<((line: string, lang: string) => CodePath[]) | null>(null);

// Find is looking through the words: a folded block shows every line, so no
// match is folded away.
export const CodeRevealContext = createContext(false);

const SHELL_LANGS = new Set(["sh", "bash", "zsh", "shell", "console", "shell-session", "shellsession", "terminal"]);

export const isShellLang = (lang: string): boolean => SHELL_LANGS.has(lang.toLowerCase());

const PROMPT = /^\s*\$ (.*)$/;

// The commands a shell block holds. A session shown with "$ " prompts gives the
// lines after them, and the lines that continue one, but not their output.
export function shellCommand(code: string): string {
  const lines = code.split("\n");
  if (!lines.some((line) => PROMPT.test(line))) return code.trim();
  const kept: string[] = [];
  let continued = false;
  for (const line of lines) {
    const prompt = PROMPT.exec(line);
    if (!prompt && !continued) continue;
    const command = prompt ? prompt[1] : line;
    kept.push(command);
    continued = command.trimEnd().endsWith("\\");
  }
  return kept.join("\n").trim();
}

// What Run in terminal types for a block, or nothing where it isn't offered: a
// shell block, or one of plain text that reads as commands and isn't a file's.
export function blockCommand(code: string, lang: string, file?: CodeFile): string {
  const runs = isShellLang(lang) || (!file && isPlainTextLang(lang) && readsAsCommands(code));
  return runs ? shellCommand(code) : "";
}
