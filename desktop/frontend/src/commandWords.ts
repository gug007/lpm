// A space inside quotes, after a backslash or in a `$(…)` doesn't end a word. A
// quote nothing closes is taken as a plain character.
const WORD = /(?:\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'[^']*'|\$\([^()]*\)|\S)+/g;

// The words of a command as they're written, quotes and all, so joining them
// back gives a command that runs the same.
export function commandWords(command: string | undefined): string[] {
  return command?.match(WORD) ?? [];
}

// A word as its pieces are quoted, or a run of the operators between commands.
export const SHELL_WORD = /(?:[^\s;&|"'\\]|\\.|"(?:[^"\\]|\\.)*"|'[^']*')+|[;&|]+/g;
