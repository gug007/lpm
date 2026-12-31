import { describe, expect, it } from "vitest";
import {
  configuredHotkeyCombos,
  hotkeyDefs,
  HOTKEY_OFF,
  hotkeyTakes,
  normalizeHotkeys,
  resolveHotkey,
} from "./hotkeys";
import { projectHotkeyLabel } from "./hooks/useSidebarProjectKeys";

describe("hotkeyDefs", () => {
  it("steps tabs, panes and prompts with PageDown / PageUp off macOS, where Ctrl+Alt+arrows switch workspaces", () => {
    expect(Object.fromEntries(hotkeyDefs(false).map((d) => [d.id, d.default]))).toEqual({
      tabSwitchNext: "cmd+pagedown",
      tabSwitchPrev: "cmd+pageup",
      paneFocusNext: "cmd+shift+pagedown",
      paneFocusPrev: "cmd+shift+pageup",
      promptPrev: "alt+pageup",
      promptNext: "alt+pagedown",
      renameProject: "cmd+r",
      duplicateProject: "cmd+n",
      pinProject: "cmd+alt+p",
      deleteProject: "cmd+shift+backspace",
      workStatusMenu: "cmd+alt+s",
    });
  });

  it("gives Dictate ⌥⌘V on macOS only, where VoiceToText runs", () => {
    expect(hotkeyDefs(true).find((d) => d.id === "dictate")?.default).toBe("cmd+alt+v");
    expect(hotkeyDefs(false).some((d) => d.id === "dictate")).toBe(false);
  });
});

describe("normalizeHotkeys", () => {
  it("returns a dense default map for missing/empty input", () => {
    expect(normalizeHotkeys(undefined)).toEqual({
      tabSwitchNext: "cmd+alt+arrowright",
      tabSwitchPrev: "cmd+alt+arrowleft",
      paneFocusNext: "cmd+alt+arrowdown",
      paneFocusPrev: "cmd+alt+arrowup",
      promptPrev: "cmd+alt+shift+arrowup",
      promptNext: "cmd+alt+shift+arrowdown",
      renameProject: "cmd+r",
      duplicateProject: "cmd+n",
      pinProject: "cmd+alt+p",
      deleteProject: "cmd+shift+backspace",
      workStatusMenu: "cmd+alt+s",
      dictate: "cmd+alt+v",
    });
  });

  it("keeps valid entries and defaults invalid ones", () => {
    expect(normalizeHotkeys({ tabSwitchNext: "cmd+shift+]", tabSwitchPrev: "" })).toEqual({
      tabSwitchNext: "cmd+shift+]",
      tabSwitchPrev: "cmd+alt+arrowleft",
      paneFocusNext: "cmd+alt+arrowdown",
      paneFocusPrev: "cmd+alt+arrowup",
      promptPrev: "cmd+alt+shift+arrowup",
      promptNext: "cmd+alt+shift+arrowdown",
      renameProject: "cmd+r",
      duplicateProject: "cmd+n",
      pinProject: "cmd+alt+p",
      deleteProject: "cmd+shift+backspace",
      workStatusMenu: "cmd+alt+s",
      dictate: "cmd+alt+v",
    });
  });
});

describe("resolveHotkey", () => {
  it("falls back to the registry default when unset", () => {
    expect(resolveHotkey(undefined, "tabSwitchNext")).toBe("cmd+alt+arrowright");
    expect(resolveHotkey({ tabSwitchNext: "" }, "tabSwitchNext")).toBe("cmd+alt+arrowright");
  });

  it("returns a configured value", () => {
    expect(resolveHotkey({ tabSwitchNext: "cmd+shift+]" }, "tabSwitchNext")).toBe("cmd+shift+]");
  });
});

describe("configuredHotkeyCombos", () => {
  it("collects the canonical combos of all configurable hotkeys, with their names", () => {
    expect(configuredHotkeyCombos(undefined)).toEqual(
      new Map([
        ["cmd+alt+arrowright", "Next tab"],
        ["cmd+alt+arrowleft", "Previous tab"],
        ["cmd+alt+arrowdown", "Next pane"],
        ["cmd+alt+arrowup", "Previous pane"],
        ["cmd+alt+shift+arrowup", "Previous prompt"],
        ["cmd+alt+shift+arrowdown", "Next prompt"],
        ["cmd+r", "Rename project"],
        ["cmd+n", "Duplicate project"],
        ["cmd+alt+p", "Pin project"],
        ["cmd+shift+backspace", "Delete project"],
        ["cmd+alt+s", "Status menu"],
        ["cmd+alt+v", "Dictate"],
      ]),
    );
  });

  it("excludes the row being edited", () => {
    const others = configuredHotkeyCombos(undefined, "tabSwitchNext");
    expect(others.has("cmd+alt+arrowright")).toBe(false);
    expect(others.size).toBe(configuredHotkeyCombos(undefined).size - 1);
  });
});

describe("hotkeyTakes", () => {
  const y = { key: "y", meta: true, shift: false, alt: false };

  it("finds a chord recorded for a hotkey", () => {
    expect(hotkeyTakes(undefined, y)).toBe(false);
    expect(hotkeyTakes({ dictate: "cmd+y" }, y)).toBe(true);
  });
});

describe("a shortcut turned off", () => {
  const off = normalizeHotkeys({ deleteProject: HOTKEY_OFF });

  it("stays off when the settings are read again, and holds no keys", () => {
    expect(off.deleteProject).toBe("off");
    expect(normalizeHotkeys(JSON.parse(JSON.stringify(off))).deleteProject).toBe("off");
    expect(configuredHotkeyCombos(off).has("cmd+shift+backspace")).toBe(false);
    expect(configuredHotkeyCombos({}).has("cmd+shift+backspace")).toBe(true);
    expect(hotkeyTakes(off, { key: "Backspace", meta: true, shift: true })).toBe(false);
    expect(projectHotkeyLabel(off, "deleteProject")).toBeUndefined();
  });
});
