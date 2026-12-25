import { BUILTIN_SHORTCUT_GROUPS } from "./builtinShortcuts";
import { HOTKEYS, resolveHotkey } from "./hotkeys";
import { defaultQuickTerminalKey, globalKeyLabel } from "./quickTerminalKeys";
import { formatShortcut, parseShortcut } from "./shortcutParse";
import type { Settings } from "./store/settings";

const FIXED = new Map(
  BUILTIN_SHORTCUT_GROUPS.flatMap((g) => g.shortcuts.map((s) => [`shortcut.builtin.${s.id}`, s.keys])),
);
const CHANGEABLE = new Map(HOTKEYS.map((def) => [`shortcut.${def.id}`, def.id]));

/** The keys a Settings › Shortcuts row stands for right now, as that page draws
 *  them. None for a row without keys that work: any other setting, the quick
 *  terminal while it is off, or a machine whose settings haven't been read. */
export function settingShortcutKeys(rowId: string, settings: Settings | undefined): string | undefined {
  const fixed = FIXED.get(rowId);
  if (fixed || !settings) return fixed;
  if (rowId === "shortcut.quickTerminal") {
    const quick = settings.quickTerminal;
    return quick?.enabled ? globalKeyLabel(quick.key ?? defaultQuickTerminalKey()) : undefined;
  }
  const hotkey = CHANGEABLE.get(rowId);
  const parsed = hotkey && parseShortcut(resolveHotkey(settings.hotkeys, hotkey));
  return parsed ? formatShortcut(parsed) : undefined;
}
