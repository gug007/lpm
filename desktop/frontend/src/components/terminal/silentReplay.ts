import type { Terminal } from "@xterm/xterm";

/**
 * Writes output a program made for an earlier screen. The questions in it (where
 * the cursor is, what the terminal is) had their answers then: the emulator would
 * answer again, and the program would read that as typing.
 */
export function silentReplay(term: Pick<Terminal, "write">) {
  let replaying = false;
  return {
    // Writes are parsed in turn, so what was written before still gets answers.
    write: (put: () => void) => {
      term.write("", () => {
        replaying = true;
      });
      put();
      term.write("", () => {
        replaying = false;
      });
    },
    replaying: () => replaying,
  };
}
