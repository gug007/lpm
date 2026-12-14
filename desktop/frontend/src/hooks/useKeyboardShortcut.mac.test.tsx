// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../platform", () => ({
  platform: "macos",
  isMac: true,
  isLinux: false,
  isWindows: false,
}));

import { isBoundChord, useKeyboardShortcut } from "./useKeyboardShortcut";
import { handleMacLineEdit, macLineEditBytes } from "../components/terminal/terminalKeys";
import { useSettingsStore } from "../store/settings";

let container: HTMLDivElement;
let root: Root;

function LineStartAction({ enabled }: { enabled: boolean }) {
  useKeyboardShortcut({ key: "arrowleft", meta: true, shift: false, alt: false }, () => {}, enabled);
  return null;
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("useKeyboardShortcut on macOS", () => {
  it("lets a shortcut the user bound to ⌘← win over the terminal's line start", () => {
    const chord = new KeyboardEvent("keydown", { key: "ArrowLeft", metaKey: true });
    expect(macLineEditBytes(chord)).toBe("\x01");

    act(() => root.render(<LineStartAction enabled />));
    expect(isBoundChord(chord)).toBe(true);
    expect(macLineEditBytes(chord)).toBeNull();

    act(() => root.render(<LineStartAction enabled={false} />));
    expect(isBoundChord(chord)).toBe(false);
    expect(macLineEditBytes(chord)).toBe("\x01");
  });

  it("sends on keydown, swallows the keyup, and stands down for an IME or a taken key", () => {
    const sent: string[] = [];
    const term = { input: (b: string) => void sent.push(b) };
    const down = (init: KeyboardEventInit = {}) =>
      new KeyboardEvent("keydown", { key: "Backspace", metaKey: true, cancelable: true, ...init });

    const plain = down();
    expect(handleMacLineEdit(plain, term)).toBe(true);
    expect(plain.defaultPrevented).toBe(true);
    expect(handleMacLineEdit(new KeyboardEvent("keyup", { key: "Backspace", metaKey: true }), term)).toBe(true);
    expect(sent).toEqual(["\x15"]);

    expect(handleMacLineEdit(down({ isComposing: true }), term)).toBe(false);
    const taken = down();
    taken.preventDefault();
    expect(handleMacLineEdit(taken, term)).toBe(false);
    expect(sent).toEqual(["\x15"]);
  });

  it("sends nothing while the switch is off", () => {
    const sent: string[] = [];
    const left = new KeyboardEvent("keydown", { key: "ArrowLeft", metaKey: true, cancelable: true });
    useSettingsStore.setState({ terminalCmdLineKeys: false });
    try {
      expect(handleMacLineEdit(left, { input: (b: string) => void sent.push(b) })).toBe(false);
      expect(left.defaultPrevented).toBe(false);
      expect(sent).toEqual([]);
    } finally {
      useSettingsStore.setState({ terminalCmdLineKeys: undefined });
    }
  });
});
