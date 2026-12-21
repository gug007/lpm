// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import {
  KittyKeyboard,
  KittyKeyboardEventType as EventType,
  KittyKeyboardFlags as Flags,
} from "@xterm/xterm/src/common/input/KittyKeyboard";
import { numpadEnterAsEnter } from "./numpadEnter";

function numpadEnter(type = "keydown", init: KeyboardEventInit = {}): KeyboardEvent {
  return new KeyboardEvent(type, { key: "Enter", code: "NumpadEnter", keyCode: 13, ...init });
}

function sent(e: KeyboardEvent, flags: number, eventType?: EventType): string | undefined {
  return new KittyKeyboard().evaluate(e, flags, eventType).key;
}

function sentAsEnter(e: KeyboardEvent, flags: number, eventType?: EventType): string | undefined {
  numpadEnterAsEnter(e);
  return sent(e, flags, eventType);
}

describe("numpad Enter in a terminal", () => {
  it("is the keypad key to xterm's kitty encoder when left alone", () => {
    expect(sent(numpadEnter(), Flags.DISAMBIGUATE_ESCAPE_CODES)).toBe("\x1b[57414u");
  });

  it("is sent as the main Enter key", () => {
    const allKeys = Flags.DISAMBIGUATE_ESCAPE_CODES | Flags.REPORT_ALL_KEYS_AS_ESCAPE_CODES;
    expect(sentAsEnter(numpadEnter(), Flags.DISAMBIGUATE_ESCAPE_CODES)).toBe("\r");
    expect(sentAsEnter(numpadEnter("keydown", { shiftKey: true }), Flags.DISAMBIGUATE_ESCAPE_CODES)).toBe("\x1b[13;2u");
    expect(sentAsEnter(numpadEnter(), allKeys)).toBe("\x1b[13u");
    expect(sentAsEnter(numpadEnter("keyup"), allKeys | Flags.REPORT_EVENT_TYPES, EventType.RELEASE)).toBe("\x1b[13;1:3u");
  });

  it("leaves every other key as it is", () => {
    for (const code of ["Enter", "Numpad1", "NumpadAdd", "KeyC"]) {
      const e = new KeyboardEvent("keydown", { code });
      numpadEnterAsEnter(e);
      expect(e.code).toBe(code);
    }
  });
});
