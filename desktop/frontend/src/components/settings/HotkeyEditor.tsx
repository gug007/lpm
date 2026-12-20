import { configuredHotkeyCombos, HOTKEYS, resolveHotkey, type HotkeyId } from "../../hotkeys";
import { PANE_MAY_TAKE } from "../../shortcutParse";
import { captureShortcut } from "../../shortcutRecord";
import { useWorkStatusesStore } from "../../store/workStatuses";
import { withWorkStatusShortcuts } from "../../workStatusShortcuts";
import { ShortcutRecorder } from "../ui/ShortcutRecorder";
import { useSettingsTarget } from "./settingsTarget";
import { ShortcutResetButton } from "./ShortcutResetButton";

// One of lpm's changeable shortcuts: its keys to record new ones over, and a
// reset once it differs from the default.
export function HotkeyEditor({ id }: { id: HotkeyId }) {
  const { settings, update } = useSettingsTarget();
  const hotkeys = settings.hotkeys;
  const statusShortcuts = useWorkStatusesStore((s) => s.shortcuts);
  const def = HOTKEYS.find((d) => d.id === id);
  if (!def) return null;
  const value = resolveHotkey(hotkeys, id);
  const set = (next: string) => void update({ hotkeys: { ...hotkeys, [id]: next } });
  const reserved = withWorkStatusShortcuts(configuredHotkeyCombos(hotkeys, id), statusShortcuts);
  const pane = id === "paneFocusNext" || id === "paneFocusPrev";

  return (
    <div className="flex items-start gap-2">
      {value !== def.default && <ShortcutResetButton onClick={() => set(def.default)} />}
      <ShortcutRecorder
        value={value}
        onChange={set}
        reserved={reserved}
        capture={pane ? (event) => captureShortcut(event, reserved, undefined, undefined, PANE_MAY_TAKE) : undefined}
      />
    </div>
  );
}
