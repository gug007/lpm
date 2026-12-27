import {
  DEFAULT_TERMINAL_FONT_SIZE,
  MAX_TERMINAL_FONT_SIZE,
  MIN_TERMINAL_FONT_SIZE,
  steppedTerminalFontSize,
  terminalFontSizeOf,
} from "./hooks/useTerminalFontSize";
import { toast } from "./notifications/toast";
import { getSettings, saveSettings } from "./store/settings";

const EVERY = "All terminals";

function reach(size: number): string {
  if (size === MAX_TERMINAL_FONT_SIZE) return `${EVERY} · Largest size`;
  if (size === MIN_TERMINAL_FONT_SIZE) return `${EVERY} · Smallest size`;
  return EVERY;
}

async function apply(step: number): Promise<void> {
  const size = terminalFontSizeOf(getSettings().terminalFontSize);
  const next = step === 0 ? DEFAULT_TERMINAL_FONT_SIZE : steppedTerminalFontSize(size, step);
  if (next !== size) await saveSettings({ terminalFontSize: next });
  toast(`Terminal text size ${next}`, {
    id: "terminal-font-size",
    description: reach(next),
    action:
      next === DEFAULT_TERMINAL_FONT_SIZE
        ? undefined
        : { label: "Reset", onClick: () => void stepTerminalFontSize(0), staysOpen: true },
  });
}

let last = Promise.resolve();

/** Bigger (1), smaller (-1) or back to the default (0): every terminal's text size,
 *  said in a toast that each further step replaces. Quick presses take turns, so
 *  each one steps from the size the last one saved. */
export function stepTerminalFontSize(step: number): Promise<void> {
  last = last.then(() => apply(step)).catch((err) => void toast.error(`Couldn't save the terminal text size: ${err}`));
  return last;
}
