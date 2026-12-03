import { createContext } from "react";

// What a shell block's Run in terminal does where a project is at hand: with
// none, a block offers Copy alone.
export const CodeRunContext = createContext<((command: string) => void) | null>(null);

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
