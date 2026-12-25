import { describe, expect, it, vi } from "vitest";

vi.mock("./platform", async (orig) => ({
  ...(await orig<typeof import("./platform")>()),
  isMac: true,
  isLinux: false,
  isWindows: false,
}));

import { settingShortcutKeys } from "./settingsShortcutKeys";
import { settingsFromFile } from "./store/settings";

const settings = settingsFromFile({ hotkeys: { renameProject: "cmd+alt+j", duplicateProject: "" } });

describe("settingShortcutKeys", () => {
  it("gives a fixed shortcut's keys, and a changeable one's as they are now", () => {
    expect(settingShortcutKeys("shortcut.builtin.split-down", settings)).toBe("⌘⇧D");
    expect(settingShortcutKeys("shortcut.pinProject", settings)).toBe("⌘⌥P");
    expect(settingShortcutKeys("shortcut.renameProject", settings)).toBe("⌘⌥J");
    expect(settingShortcutKeys("shortcut.duplicateProject", settings)).toBe("⌘N");
  });

  it("doesn't guess at a machine whose settings haven't been read", () => {
    expect(settingShortcutKeys("shortcut.renameProject", undefined)).toBeUndefined();
    expect(settingShortcutKeys("shortcut.builtin.split-down", undefined)).toBe("⌘⇧D");
  });

  it("shows the quick terminal's key only while it is on", () => {
    const on = settingsFromFile({ quickTerminal: { enabled: true, key: "ctrl+alt+super+KeyG" } });
    expect(settingShortcutKeys("shortcut.quickTerminal", on)).toBe("⌃⌥⌘G");
    expect(settingShortcutKeys("shortcut.quickTerminal", settings)).toBeUndefined();
  });

  it("has nothing for a setting that isn't a shortcut", () => {
    expect(settingShortcutKeys("general.theme", settings)).toBeUndefined();
  });
});
