import type { Terminal } from "@xterm/xterm";

// What xterm says on its own while it reads output: device attributes, cursor,
// window and mode reports, keyboard flags, its version and its colors.
const ANSWER =
  /^(?:\x1b\[[?>=]?[\d;]*(?:\$y|[cnRt])|\x1b\[\?\d*u|\x1bP[^\x1b]*\x1b\\|\x1b\]\d+;[^\x07\x1b]*(?:\x07|\x1b\\))+$/;
const FOCUS = /^\x1b\[[IO]$/;

// How a full replay from a connected computer starts (SCREEN_RESET, peerclient.rs).
const FULL_REPLAY = "\x1b[?1049l\x1b[?6l\x1b[?7h\x1b(B\x1b[r";

export const isFullReplay = (data: string): boolean => data.startsWith(FULL_REPLAY);

export interface ReplayAnswers {
  /** Writes output its programs were already answered about. */
  write: (data: string, parsed?: () => void) => void;
  /** Whether `data` is this screen answering a replay. */
  drops: (data: string) => boolean;
}

/** A replay holds what programs asked the terminal the first time round. Answered
 *  again, the answers are typed into whatever runs there now: a shell recalls its
 *  last command and adds the rest to it. Typing goes on as usual. */
export function replayAnswers(
  term: Pick<Terminal, "write" | "modes">,
  send: (data: string) => void,
): ReplayAnswers {
  let parsing = 0;
  let focus = "";
  return {
    write: (data, parsed) => {
      // Writes are parsed in turn, so what was written before still gets answers.
      term.write("", () => {
        parsing++;
      });
      term.write(data, () => {
        parsing--;
        parsed?.();
        if (parsing || !focus) return;
        // A program that still listens for focus hears where it is now.
        if (term.modes.sendFocusMode) send(focus);
        focus = "";
      });
    },
    drops: (data) => {
      if (!parsing) return false;
      if (!FOCUS.test(data)) return ANSWER.test(data);
      focus = data;
      return true;
    },
  };
}
