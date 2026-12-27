import type { ITerminalAddon, Terminal } from "@xterm/xterm";
import { getSettings, useSettingsStore } from "./store/settings";

export const TERMINAL_HISTORY_LINES = [10_000, 50_000, 100_000] as const;
export const DEFAULT_TERMINAL_HISTORY = TERMINAL_HISTORY_LINES[0];

/** How many lines a terminal keeps above its screen: one of the offered
 *  amounts, the usual one for anything else. */
export function terminalHistoryOf(value: unknown): number {
  return TERMINAL_HISTORY_LINES.find((lines) => lines === value) ?? DEFAULT_TERMINAL_HISTORY;
}

/** Holds a terminal to the History setting for as long as it lives, on screen or
 *  not, so one in another project keeps its older lines from the moment it's raised. */
export class HistoryAddon implements ITerminalAddon {
  private stop: (() => void) | null = null;

  activate(term: Terminal): void {
    const apply = (value: unknown) => {
      const lines = terminalHistoryOf(value);
      if (term.options.scrollback !== lines) term.options.scrollback = lines;
    };
    apply(getSettings().terminalHistoryLines);
    this.stop = useSettingsStore.subscribe((s) => apply(s.terminalHistoryLines));
  }

  dispose(): void {
    this.stop?.();
    this.stop = null;
  }
}
