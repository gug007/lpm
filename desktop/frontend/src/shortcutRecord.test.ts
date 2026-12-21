import { describe, expect, it } from "vitest";
import { PANE_MAY_TAKE, type HeldCombos } from "./shortcutParse";
import { captureShortcut, shortcutRequirementHint } from "./shortcutRecord";

type Mods = Partial<Record<"ctrl" | "meta" | "shift" | "alt" | "altGraph", boolean>>;

const press = (key: string, mods: Mods = {}, code = "") => ({
  key,
  code,
  ctrlKey: !!mods.ctrl,
  metaKey: !!mods.meta,
  shiftKey: !!mods.shift,
  altKey: !!mods.alt,
  getModifierState: (k: string) => k === "AltGraph" && !!mods.altGraph,
});

const pc = (key: string, mods: Mods = {}, reserved?: HeldCombos) =>
  captureShortcut(press(key, mods), reserved, undefined, false);
const mac = (key: string, mods: Mods = {}, reserved?: HeldCombos) =>
  captureShortcut(press(key, mods), reserved, undefined, true);

describe("captureShortcut on macOS", () => {
  it("records ⌘ and ⌥ chords as before", () => {
    expect(mac("G", { meta: true, shift: true })).toEqual({ kind: "capture", canonical: "cmd+shift+g" });
    expect(mac("g", { ctrl: true })).toEqual({ kind: "capture", canonical: "cmd+g" });
    expect(mac("ArrowRight", { alt: true })).toEqual({ kind: "capture", canonical: "alt+arrowright" });
  });

  it("records an ⌥ letter chord by its physical key, not the character ⌥ types", () => {
    const optionPress = (key: string, code: string) =>
      captureShortcut(press(key, { meta: true, alt: true }, code), undefined, undefined, true);
    expect(optionPress("∆", "KeyJ")).toEqual({ kind: "capture", canonical: "cmd+alt+j" });
    expect(optionPress("Dead", "KeyE")).toEqual({ kind: "capture", canonical: "cmd+alt+e" });
    expect(optionPress("¡", "Digit1")).toEqual({ kind: "capture", canonical: "cmd+alt+1" });
    expect(optionPress("®", "KeyR")).toEqual({ kind: "hint", text: "⌘⌥R is reserved by lpm" });
  });

  it("explains missing modifiers and reserved combos in macOS glyphs", () => {
    expect(mac("j")).toEqual({ kind: "hint", text: "Add ⌘ or ⌥ to make a shortcut" });
    expect(mac("t", { meta: true })).toEqual({ kind: "hint", text: "⌘T is reserved by lpm" });
    expect(mac("j", { meta: true }, new Map([["cmd+j", "Next tab"]]))).toEqual({
      kind: "hint",
      text: "⌘J is already used by “Next tab”",
    });
    expect(mac("Shift", { shift: true })).toEqual({ kind: "ignore" });
  });

  it("lets the pane shortcuts take back ⌘⌥↑ / ⌘⌥↓ while other rows stay away from the Files chords", () => {
    const pane = (key: string, mods: Mods, reserved?: HeldCombos) =>
      captureShortcut(press(key, mods), reserved, PANE_MAY_TAKE, true, false);
    expect(pane("ArrowDown", { meta: true, alt: true })).toEqual({ kind: "capture", canonical: "cmd+alt+arrowdown" });
    expect(pane("ArrowUp", { meta: true, alt: true })).toEqual({ kind: "capture", canonical: "cmd+alt+arrowup" });
    expect(pane("ArrowUp", { meta: true, alt: true }, new Map([["cmd+alt+arrowup", "Previous pane"]]))).toEqual({
      kind: "hint",
      text: "⌘⌥↑ is already used by “Previous pane”",
    });
    expect(pane("t", { meta: true })).toEqual({ kind: "hint", text: "⌘T is reserved by lpm" });
    expect(mac("ArrowDown", { meta: true, alt: true })).toEqual({ kind: "hint", text: "⌘⌥↓ is reserved by lpm" });
  });
});

describe("captureShortcut on Linux and Windows", () => {
  it("stores the ⌘ chord a physical press stands for", () => {
    expect(pc("G", { ctrl: true, shift: true })).toEqual({ kind: "capture", canonical: "cmd+g" });
    expect(pc("g", { ctrl: true, alt: true })).toEqual({ kind: "capture", canonical: "cmd+alt+g" });
    expect(pc("G", { ctrl: true, alt: true, shift: true })).toEqual({ kind: "capture", canonical: "cmd+shift+g" });
    expect(pc("F5", { ctrl: true })).toEqual({ kind: "capture", canonical: "cmd+f5" });
    expect(pc("Home", { alt: true, shift: true })).toEqual({ kind: "capture", canonical: "alt+shift+home" });
  });

  it("records the Latin letter of the physical key on non-Latin layouts", () => {
    expect(captureShortcut(press("О", { ctrl: true, shift: true }, "KeyJ"), undefined, undefined, false)).toEqual({
      kind: "capture",
      canonical: "cmd+j",
    });
    expect(captureShortcut(press("о", { ctrl: true }, "KeyJ"), undefined, undefined, false)).toEqual({
      kind: "hint",
      text: "Ctrl+J is kept for the terminal. Add Shift",
    });
  });

  it("keeps plain Ctrl+letter, Alt+letter and terminal control keys for the terminal", () => {
    expect(pc("j", { ctrl: true })).toEqual({ kind: "hint", text: "Ctrl+J is kept for the terminal. Add Shift" });
    expect(pc("j", { alt: true })).toEqual({ kind: "hint", text: "Alt+J is kept for the terminal. Add Ctrl" });
    expect(pc("[", { ctrl: true })).toEqual({ kind: "hint", text: "Ctrl+[ is kept for the terminal" });
    expect(pc("j")).toEqual({ kind: "hint", text: "Add Ctrl to make a shortcut" });
  });

  it("refuses Super/Win, AltGr characters and system chords", () => {
    expect(pc("j", { meta: true })).toEqual({ kind: "hint", text: "Super shortcuts belong to the system" });
    expect(pc("@", { ctrl: true, alt: true, altGraph: true })).toEqual({
      kind: "hint",
      text: "Add Ctrl to make a shortcut",
    });
    expect(pc("ArrowLeft", { ctrl: true, alt: true })).toEqual({
      kind: "hint",
      text: "Ctrl+Alt+← is reserved by the system",
    });
    expect(pc("t", { ctrl: true, alt: true })).toEqual({
      kind: "hint",
      text: "Ctrl+Alt+T is reserved by the system",
    });
    expect(pc("Tab", { alt: true })).toEqual({ kind: "hint", text: "Alt+Tab is reserved by the system" });
  });

  it("refuses the input method's Ctrl+Shift+U on Linux only", () => {
    const linux = (key: string, mods: Mods) => captureShortcut(press(key, mods, "KeyU"), undefined, undefined, false, true);
    expect(linux("U", { ctrl: true, shift: true })).toEqual({
      kind: "hint",
      text: "Ctrl+Shift+U is reserved by the system",
    });
    expect(linux("u", { ctrl: true, alt: true })).toEqual({ kind: "capture", canonical: "cmd+alt+u" });
    expect(pc("U", { ctrl: true, shift: true })).toEqual({ kind: "capture", canonical: "cmd+u" });
  });

  it("names lpm's own chords by their physical keys", () => {
    expect(pc("T", { ctrl: true, shift: true })).toEqual({ kind: "hint", text: "Ctrl+Shift+T is reserved by lpm" });
    expect(pc("PageDown", { ctrl: true, alt: true })).toEqual({
      kind: "hint",
      text: "Ctrl+Alt+PageDown is reserved by lpm",
    });
    expect(pc("J", { ctrl: true, shift: true }, new Map([["cmd+j", "Next tab"]]))).toEqual({
      kind: "hint",
      text: "Ctrl+Shift+J is already used by “Next tab”",
    });
  });

  it("blocks a chord that lands on a reserved one's physical keys", () => {
    expect(pc("C", { ctrl: true, alt: true, shift: true })).toEqual({
      kind: "hint",
      text: "Ctrl+Alt+Shift+C is reserved by lpm",
    });
    expect(pc("J", { ctrl: true, alt: true, shift: true }, new Map([["cmd+alt+shift+j", "Next tab"]]))).toEqual({
      kind: "hint",
      text: "Ctrl+Alt+Shift+J is already used by “Next tab”",
    });
  });

  it("words the requirement for each platform", () => {
    expect(shortcutRequirementHint(true)).toBe("Requires ⌘ or ⌥.");
    expect(shortcutRequirementHint(false)).toBe("Requires Ctrl, plus Shift or Alt for letters.");
  });
});
