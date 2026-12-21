import { describe, expect, it, vi } from "vitest";
import { selectionCopyKey } from "./selectionCopyKey";

function key(over: Partial<KeyboardEvent> = {}): KeyboardEvent {
  return {
    type: "keydown",
    key: "c",
    code: "KeyC",
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    repeat: false,
    preventDefault: vi.fn(),
    ...over,
  } as unknown as KeyboardEvent;
}

function setup(selected: boolean, windows = true) {
  const copy = vi.fn();
  const term = {
    hasSelection: () => selected,
    clearSelection: vi.fn(() => {
      selected = false;
    }),
  };
  return { copy, term, handle: selectionCopyKey(term, copy, windows) };
}

describe("Ctrl+C in a Windows terminal", () => {
  it("copies the selection and drops it instead of interrupting", () => {
    const { copy, term, handle } = setup(true);
    const e = key();
    expect(handle(e)).toBe(true);
    expect(copy).toHaveBeenCalledTimes(1);
    expect(term.clearSelection).toHaveBeenCalledTimes(1);
    expect(e.preventDefault).toHaveBeenCalled();
  });

  it("interrupts when nothing is selected", () => {
    const { copy, handle } = setup(false);
    const e = key();
    expect(handle(e)).toBe(false);
    expect(handle(key({ type: "keyup" }))).toBe(false);
    expect(copy).not.toHaveBeenCalled();
    expect(e.preventDefault).not.toHaveBeenCalled();
  });

  it("keeps the rest of a press that copied away from the program", () => {
    const { copy, handle } = setup(true);
    expect(handle(key())).toBe(true);
    const repeat = key({ repeat: true });
    expect(handle(repeat)).toBe(true);
    expect(repeat.preventDefault).toHaveBeenCalled();
    expect(handle(key({ type: "keypress" }))).toBe(true);
    expect(handle(key({ type: "keyup", ctrlKey: false }))).toBe(true);
    expect(copy).toHaveBeenCalledTimes(1);
  });

  it("interrupts on the press after the copy", () => {
    const { handle } = setup(true);
    handle(key());
    handle(key({ type: "keyup" }));
    expect(handle(key())).toBe(false);
    expect(handle(key({ repeat: true }))).toBe(false);
    expect(handle(key({ type: "keyup" }))).toBe(false);
  });

  it("starts over when the release of the copy press never arrived", () => {
    const { handle } = setup(true);
    handle(key());
    expect(handle(key())).toBe(false);
    expect(handle(key({ type: "keyup" }))).toBe(false);
  });

  it("copies from the physical C key on a layout that reports its own letter", () => {
    const { copy, handle } = setup(true);
    expect(handle(key({ key: "с" }))).toBe(true);
    expect(copy).toHaveBeenCalledTimes(1);
  });

  it("leaves other chords and other keys alone", () => {
    for (const over of [
      { shiftKey: true },
      { altKey: true },
      { metaKey: true },
      { ctrlKey: false },
      { key: "v", code: "KeyV" },
    ]) {
      const { copy, term, handle } = setup(true);
      expect(handle(key(over))).toBe(false);
      expect(copy).not.toHaveBeenCalled();
      expect(term.clearSelection).not.toHaveBeenCalled();
    }
  });

  it("stays the interrupt on macOS and Linux, selection or not", () => {
    const { copy, term, handle } = setup(true, false);
    expect(handle(key())).toBe(false);
    expect(handle(key({ type: "keyup" }))).toBe(false);
    expect(copy).not.toHaveBeenCalled();
    expect(term.clearSelection).not.toHaveBeenCalled();
  });
});
