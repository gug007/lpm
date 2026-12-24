import { useMemo, type RefObject } from "react";
import { resolveHotkey, type HotkeyId } from "../../hotkeys";
import { actionTakes } from "../../hooks/useActionShortcuts";
import { useKeyboardShortcut, type KeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { parseShortcut } from "../../shortcutParse";
import { useSettingsStore } from "../../store/settings";
import { blockingDialogOpen } from "../ui/blockingDialog";
import type { ConversationRowsPlace } from "./ConversationRows";

const STEPS: Array<[HotkeyId, 1 | -1]> = [
  ["promptPrev", -1],
  ["promptNext", 1],
];

// The previous and the next prompt of the chat on screen, on the keys set in
// Settings › Shortcuts, from the message box too: heard before it, which takes
// ↑ for the messages sent before.
export function usePromptKeys(place: RefObject<ConversationRowsPlace | null>, enabled: boolean): void {
  const hotkeys = useSettingsStore((s) => s.hotkeys);
  const steps = useMemo(() => {
    const by = new Map<KeyboardShortcut, 1 | -1>();
    for (const [id, step] of STEPS) {
      const chord = parseShortcut(resolveHotkey(hotkeys, id));
      if (chord) by.set({ ...chord, preventDefault: false }, step);
    }
    return by;
  }, [hotkeys]);
  useKeyboardShortcut(
    [...steps.keys()],
    (event, matched) => {
      const by = steps.get(matched);
      if (!by || blockingDialogOpen() || actionTakes(matched)) return;
      event.preventDefault();
      event.stopPropagation();
      place.current?.toPrompt(by);
    },
    enabled && steps.size > 0,
    true,
  );
}
