import { useCallback } from "react";
import {
  DEFAULT_PANE_TOOLBAR,
  isDefaultPaneToolbar,
  paneMenuActions,
  withPaneToolbar,
  type PaneActionId,
} from "../paneActions";
import { useSettingsStore } from "../store/settings";

// Actions a pane can lack: no Pull requests or Notes outside a project, no Resume without a session history to open, no
// Automations outside a local project, no Undo last turn without an agent in
// front, or with its chat open, where each turn has its own.
type OptionalPaneActions = Record<"pulls" | "notes" | "resume" | "automations" | "undoTurn", boolean>;

// The split of pane actions between the header's toolbar and its menu, and the
// moves between them, persisted in settings and shared by every pane.
export function usePaneToolbar(optional: OptionalPaneActions) {
  const onToolbar = useSettingsStore((s) => s.paneToolbar ?? DEFAULT_PANE_TOOLBAR);
  const update = useSettingsStore((s) => s.update);

  // Read the layout at click time, not at render time: a write goes through the
  // settings file, so a second move made before this re-renders would otherwise
  // be computed from, and clobber back to, the pre-move list.
  const move = useCallback(
    (id: PaneActionId, toToolbar: boolean) => {
      const current = useSettingsStore.getState().paneToolbar ?? DEFAULT_PANE_TOOLBAR;
      void update({ paneToolbar: withPaneToolbar(current, id, toToolbar) });
    },
    [update],
  );
  const reset = useCallback(() => void update({ paneToolbar: undefined }), [update]);

  const available = (id: PaneActionId) =>
    id === "pulls" || id === "notes" || id === "resume" || id === "automations" || id === "undoTurn" ? optional[id] : true;
  return {
    toolbar: onToolbar.filter(available),
    menu: paneMenuActions(onToolbar).filter(available),
    isDefault: isDefaultPaneToolbar(onToolbar),
    move,
    reset,
  };
}
