import { useMemo } from "react";
import { resolveHotkey } from "../hotkeys";
import { canonicalShortcut, parseShortcut } from "../shortcutParse";
import { recordingShortcut } from "../shortcutRecord";
import { useSettingsStore } from "../store/settings";
import { useWorkStatusesStore } from "../store/workStatuses";
import { workStatusChoiceKey, workStatusMenu, type WorkStatusChoice } from "../workStatus";
import { actionTakes } from "./useActionShortcuts";
import { useKeyboardShortcut, type KeyboardShortcut } from "./useKeyboardShortcut";

const modalOpen = () => document.querySelector("[data-modal-overlay]") !== null;

// A key lpm takes over the terminal: captured, and yielding to an action that
// already runs on it, to a dialog, and to a row recording keys.
function standsDown(matched: KeyboardShortcut): boolean {
  return modalOpen() || recordingShortcut() || actionTakes(matched);
}

/** The Status menu's own key, and the keys the user gave statuses. Both act on
 *  `target`: the open menu's row, else the project selected in the sidebar. */
export function useWorkStatusKeys({
  target,
  onOpenMenu,
  onPick,
}: {
  target: string | null;
  onOpenMenu: (name: string) => void;
  onPick: (name: string, choice: WorkStatusChoice) => void;
}) {
  const hotkeys = useSettingsStore((s) => s.hotkeys);
  const custom = useWorkStatusesStore((s) => s.custom);
  const order = useWorkStatusesStore((s) => s.order);
  const shortcuts = useWorkStatusesStore((s) => s.shortcuts);

  const menuKey = useMemo(() => {
    const parsed = parseShortcut(resolveHotkey(hotkeys, "workStatusMenu"));
    return parsed ? { ...parsed, preventDefault: false } : null;
  }, [hotkeys]);

  const { keys, choiceByCombo } = useMemo(() => {
    const byKey = new Map(workStatusMenu(custom, order).map((c) => [workStatusChoiceKey(c), c]));
    const keys: KeyboardShortcut[] = [];
    const choiceByCombo = new Map<string, WorkStatusChoice>();
    for (const [key, combo] of Object.entries(shortcuts ?? {})) {
      const choice = byKey.get(key);
      const parsed = parseShortcut(combo);
      if (!choice || !parsed) continue;
      keys.push({ ...parsed, preventDefault: false });
      choiceByCombo.set(canonicalShortcut(parsed), choice);
    }
    return { keys, choiceByCombo };
  }, [custom, order, shortcuts]);

  useKeyboardShortcut(
    menuKey ?? [],
    (event, matched) => {
      if (!target || standsDown(matched)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) onOpenMenu(target);
    },
    menuKey !== null,
    true,
  );

  useKeyboardShortcut(
    keys,
    (event, matched) => {
      const choice = choiceByCombo.get(canonicalShortcut(matched));
      if (!target || !choice || standsDown(matched)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) onPick(target, choice);
    },
    keys.length > 0,
    true,
  );
}
