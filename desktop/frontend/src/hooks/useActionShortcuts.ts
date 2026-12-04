import { useEffect, useMemo } from "react";
import type { ActionInfo } from "../types";
import { forEachAction } from "../actionTree";
import { useKeyboardShortcut, type KeyboardShortcut } from "./useKeyboardShortcut";
import { canonicalShortcut, parseShortcut, shortcutIdentity } from "../shortcutParse";
import { runsOnClick } from "../popup/appTab";
import { recordingShortcut } from "../shortcutRecord";

const bound = new Set<KeyboardShortcut[]>();

// Whether an action of the project on screen runs on this chord. A chord lpm
// takes for itself later on stays the action's where one already had it.
export function actionTakes(shortcut: KeyboardShortcut): boolean {
  const id = shortcutIdentity(shortcut);
  return [...bound].some((shortcuts) => shortcuts.some((s) => shortcutIdentity(s) === id));
}

// Bind every action with a command or an app (top-level or nested child) that
// carries a valid shortcut string to a global key combo that runs it. Pure
// menus and dropdowns (neither) are skipped, and the first action wins when
// two share a combo. `enabled` is the active-project gate so a hidden project's
// shortcuts never fire.
export function useActionShortcuts(
  actions: ActionInfo[] | undefined,
  run: (action: ActionInfo) => void,
  enabled: boolean,
) {
  const { shortcuts, byCanonical } = useMemo(() => {
    const shortcuts: KeyboardShortcut[] = [];
    const byCanonical = new Map<string, ActionInfo>();
    forEachAction(actions ?? [], (action) => {
      if (!runsOnClick(action) || !action.shortcut) return;
      const parsed = parseShortcut(action.shortcut);
      if (!parsed) return;
      const id = canonicalShortcut(parsed);
      if (byCanonical.has(id)) return;
      byCanonical.set(id, action);
      shortcuts.push(parsed);
    });
    return { shortcuts, byCanonical };
  }, [actions]);

  const live = enabled && shortcuts.length > 0;
  useEffect(() => {
    if (!live) return;
    bound.add(shortcuts);
    return () => {
      bound.delete(shortcuts);
    };
  }, [live, shortcuts]);

  useKeyboardShortcut(
    shortcuts,
    (_event, matched) => {
      if (recordingShortcut()) return;
      const action = byCanonical.get(canonicalShortcut(matched));
      if (action) run(action);
    },
    live,
    true,
  );
}
