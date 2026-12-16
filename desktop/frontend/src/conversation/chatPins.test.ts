import { describe, expect, it } from "vitest";
import { pinAbove, placePins, type ChatPin } from "./chatPins";
import { conversationRows } from "./rows";
import type { ConversationItem } from "./types";

const pin = (id: string): ChatPin => ({ id, label: id });
const prompt = (id: string): ConversationItem => ({ id, kind: "prompt", text: id });
const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const step = (id: string): ConversationItem => ({ id, kind: "tool", what: "run", verb: "Ran", state: "done" });

describe("placePins", () => {
  const rows = conversationRows([prompt("p1"), text("a1"), prompt("p2"), text("m"), step("s"), text("a2"), text("a3")], false);

  it("follows the conversation, whatever order they were pinned in", () => {
    expect(placePins([pin("a1"), pin("p1")], rows, false).map((p) => p.pin.id)).toEqual(["p1", "a1"]);
  });

  it("finds a message folded into a turn's work, and one the reply starts with", () => {
    expect(placePins([pin("m"), pin("a2")], rows, false)).toEqual([
      { pin: pin("m"), row: "work:p2", folded: true },
      { pin: pin("a2"), row: "a3" },
    ]);
  });

  it("puts the ones not loaded yet first, and leaves out one that's gone", () => {
    expect(placePins([pin("a1"), pin("old")], rows, true)).toEqual([{ pin: pin("old") }, { pin: pin("a1"), row: "a1" }]);
    expect(placePins([pin("a1"), pin("old")], rows, false)).toEqual([{ pin: pin("a1"), row: "a1" }]);
  });

  it("leaves out one rewound away while older messages aren't loaded", () => {
    const older = { ...pin("older"), at: 900 };
    const rewound = { ...pin("rewound"), at: 5000 };
    expect(placePins([older, rewound, pin("a1")], rows, true, 1000)).toEqual([{ pin: older }, { pin: pin("a1"), row: "a1" }]);
  });
});

describe("pinAbove", () => {
  it("is the last one above the screen, and goes round to the last of all", () => {
    expect(pinAbove([10, 200, 900], 1000)).toBe(2);
    expect(pinAbove([10, 200, 900], 888)).toBe(1);
    expect(pinAbove([10, 200, 900], 0)).toBe(2);
    expect(pinAbove([-Infinity, 200], 100)).toBe(0);
  });
});
