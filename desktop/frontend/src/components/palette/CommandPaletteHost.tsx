import { useMemo } from "react";
import { hotkeyTakes } from "../../hotkeys";
import { actionTakes } from "../../hooks/useActionShortcuts";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { PALETTE_CHORD } from "../../palette/chord";
import { peerAliasMap, type PeerClient } from "../../peer/usePeerState";
import { recordingShortcut } from "../../shortcutRecord";
import { usePalette } from "../../store/palette";
import { useSettingsStore } from "../../store/settings";
import { blockingDialogOpen } from "../ui/blockingDialog";
import { CommandPalette } from "./CommandPalette";

// ⌘K, from anywhere in the main window but another dialog. An action or a
// hotkey someone already put on ⌘K keeps it.
export function CommandPaletteHost({ peers }: { peers: PeerClient[] }) {
  const machines = useMemo(() => peerAliasMap(peers), [peers]);
  const open = usePalette((s) => s.open);
  const show = usePalette((s) => s.show);
  const hide = usePalette((s) => s.hide);
  useKeyboardShortcut({ ...PALETTE_CHORD, preventDefault: false }, (event) => {
    if (recordingShortcut() || (!open && blockingDialogOpen())) return;
    if (actionTakes(PALETTE_CHORD) || hotkeyTakes(useSettingsStore.getState().hotkeys, PALETTE_CHORD)) return;
    event.preventDefault();
    if (open) hide();
    else show();
  });
  return open ? <CommandPalette machines={machines} peers={peers} onClose={hide} /> : null;
}
