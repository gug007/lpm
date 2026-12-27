import { hotkeyTakes } from "../hotkeys";
import { START_STOP_CHORD } from "../headerRun";
import { isMac } from "../platform";
import { useSettingsStore } from "../store/settings";
import { actionTakes } from "./useActionShortcuts";
import { useKeyboardShortcut, type KeyboardShortcut } from "./useKeyboardShortcut";

const CHORD: KeyboardShortcut = {
  ...START_STOP_CHORD,
  alt: false,
  preventDefault: false,
  ...(isMac ? { cmdOnly: true } : { code: "Period" }),
};

// Off macOS a recorder hears the shifted key as ">".
const HELD_AS = isMac ? [CHORD] : [CHORD, { ...CHORD, key: ">" }];

function taken(): boolean {
  const { hotkeys } = useSettingsStore.getState();
  return HELD_AS.some((chord) => actionTakes(chord) || hotkeyTakes(hotkeys, chord));
}

/** The header's Start, Stop or Restart from the keyboard. Holding the keys
 *  down doesn't start and stop the project over and over, and an action or a
 *  hotkey already on them keeps them. */
export function useStartStopKey(run: () => void, enabled: boolean): void {
  useKeyboardShortcut(
    CHORD,
    (event) => {
      if (taken()) return;
      event.preventDefault();
      if (!event.repeat) run();
    },
    enabled,
  );
}
