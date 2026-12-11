import { toggleBoard } from "../../boardChat";
import { hotkeyTakes } from "../../hotkeys";
import { actionTakes } from "../../hooks/useActionShortcuts";
import { useEventListener } from "../../hooks/useEventListener";
import { useKeyboardShortcut, type KeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { useAppStore } from "../../store/app";
import { useBoard } from "../../store/board";
import { useSettingsStore } from "../../store/settings";
import { keysBelongElsewhere } from "./boardKeys";

export const BOARD_CHORD: KeyboardShortcut = {
  key: "b",
  meta: true,
  shift: true,
  alt: false,
  cmdOnly: true,
  preventDefault: false,
};

// ⌘⇧B (Ctrl+Alt+Shift+B elsewhere) shows the board and goes back, or closes a
// chat open over it, and Esc on the board does too while no chat is open. An
// action or a hotkey already on ⌘⇧B keeps it.
export function useBoardKeys(): void {
  const onBoard = useAppStore((s) => s.view === "board");
  const chatOpen = useBoard((s) => s.chat !== null);
  useKeyboardShortcut(BOARD_CHORD, (event) => {
    if (actionTakes(BOARD_CHORD) || hotkeyTakes(useSettingsStore.getState().hotkeys, BOARD_CHORD)) return;
    event.preventDefault();
    toggleBoard();
  });
  useEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || keysBelongElsewhere(event)) return;
      event.preventDefault();
      toggleBoard();
    },
    window,
    onBoard && !chatOpen,
  );
}
