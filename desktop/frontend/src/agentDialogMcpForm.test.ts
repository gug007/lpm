import { describe, expect, it } from "vitest";
import { parseAgentDialog, sameDialog } from "./agentDialog";
import { mcpFormWrites, readMcpForm, type McpForm } from "./agentDialogMcpForm";

// Captured from Claude Code 2.1.337 in an 80-column pane (2026-12-07): a test
// MCP server's elicitations, as the keys took each form along.
const RULE = "─".repeat(80);
const HEAD = [RULE, "  MCP server “asker” requests your input", "  Tell me about your order", ""];
const HINT = "  Esc to cancel · ↑/↓ to navigate · Backspace to unset";
const FRESH = [
  ...HEAD,
  "  ❯ Colour*:    Type something…",
  "    Size*:      not set",
  "    Gift wrap:  not set",
  "",
  "    Accept    Decline",
  "",
  HINT,
];
const LIST_OPEN = [
  ...HEAD,
  "    Colour*:    not set",
  "  ❯ Size*:      ▾",
  "                  ◯ S",
  "                ❯ ◉ M",
  "                  ◯ L",
  "    Gift wrap:  not set",
  "",
  "    Accept    Decline",
  "",
  `${HINT} · Space to select`,
];
const REQUIRED = [
  ...HEAD,
  "  ❯ Colour*:    a@b",
  "                This field is required",
  "    Size*:      M",
  "    Gift wrap:  Yes",
  "",
  "    Accept    Decline",
  "",
  HINT,
];
const TOGGLE = [
  ...HEAD,
  "    Colour*:    teal",
  "    Size*:      M",
  "  ❯ Gift wrap:  Yes",
  "",
  "    Accept    Decline",
  "",
  `${HINT} · Space to toggle`,
];
const MANY_OPEN = [
  RULE,
  "  MCP server “asker” requests your input",
  "  Where should we deliver?",
  "",
  "    Email*:  a@b.co",
  "    Boxes:   3",
  "  ❯ Extras:  ▾",
  "               ☐ Card",
  "             ❯ ☒ Ribbon",
  "               ☐ Bag",
  "    ↓ 1 more ",
  "",
  "    Accept    Decline",
  "",
  `${HINT} · Space to toggle`,
];
const ON_DECLINE = [
  RULE,
  "  MCP server “asker” requests your input",
  "  Where should we deliver?",
  "",
  "    ↑ 1 more",
  "    Boxes:   3",
  "    Extras:  Ribbon, Bag",
  "    Speed:   Express",
  "",
  "    Accept  ❯ Decline",
  "",
  "  Esc to cancel · ↑/↓ to navigate",
];

const UP = "\x1b[A";
const DOWN = "\x1b[B";
const RIGHT = "\x1b[C";
const LEFT = "\x1b[D";
const form = (lines: string[]) => readMcpForm(lines)!;

describe("an MCP server's form", () => {
  it("reads its fields, the one being filled in and what it takes", () => {
    expect(form(FRESH)).toEqual({
      server: "asker",
      message: "Tell me about your order",
      fields: [
        { label: "Colour", required: true, value: "", current: true, kind: "text" },
        { label: "Size", required: true, value: "", current: false },
        { label: "Gift wrap", required: false, value: "", current: false },
      ],
      above: 0,
      below: 0,
    });
    const size = form(LIST_OPEN).fields[1];
    expect(size).toMatchObject({ kind: "list", value: "M", many: false });
    expect(size.choices).toEqual([
      { label: "S", picked: false, current: false },
      { label: "M", picked: true, current: true },
      { label: "L", picked: false, current: false },
    ]);
    expect(form(REQUIRED).fields[0]).toMatchObject({ value: "a@b", error: "This field is required" });
    expect(form(TOGGLE).fields[2]).toMatchObject({ kind: "toggle", value: "Yes" });
    expect(form(MANY_OPEN)).toMatchObject({ below: 1, fields: [{}, {}, { many: true, value: "Ribbon" }] });
    expect(form(ON_DECLINE)).toMatchObject({ above: 1, button: "decline", fields: [{ value: "3" }, {}, {}] });
  });

  it("is a dialog of its own, still the same one as it's filled in, but not once it says what's wrong", () => {
    const fresh = parseAgentDialog(FRESH, 80)!;
    expect(fresh.question).toBe("Tell me about your order");
    expect(fresh.options).toEqual([]);
    expect(sameDialog(fresh, parseAgentDialog(TOGGLE, 80))).toBe(true);
    expect(sameDialog(fresh, parseAgentDialog(REQUIRED, 80))).toBe(false);
  });

  it("goes to a field, past an open list and off Decline", () => {
    expect(mcpFormWrites(form(FRESH), { kind: "field", to: 2 })).toEqual([DOWN, DOWN]);
    expect(mcpFormWrites(form(LIST_OPEN), { kind: "field", to: 0 })).toEqual([LEFT, UP]);
    expect(mcpFormWrites(form(ON_DECLINE), { kind: "field", to: 0 })).toEqual([LEFT, UP, UP, UP]);
    expect(mcpFormWrites(form(ON_DECLINE), { kind: "field", to: -1 })).toEqual([LEFT, UP, UP, UP, UP]);
  });

  it("types over a text field's words", () => {
    expect(mcpFormWrites(form(FRESH), { kind: "text", text: "teal" })).toEqual(["teal"]);
    expect(mcpFormWrites(form(REQUIRED), { kind: "text", text: "teal" })).toEqual(["\x7f", "\x7f", "\x7f", "teal"]);
    expect(mcpFormWrites(form(TOGGLE), { kind: "text", text: "teal" })).toEqual([]);
  });

  it("opens a list, picks in it and closes it", () => {
    const closed = [...FRESH.slice(0, 4), "    Colour*:    teal", "  ❯ Size*:      ▸ not set", ...FRESH.slice(6, 10), `${HINT} · → to expand`];
    expect(mcpFormWrites(form(closed), { kind: "open" })).toEqual([RIGHT]);
    expect(mcpFormWrites(form(LIST_OPEN), { kind: "choose", to: 2 })).toEqual([DOWN, " "]);
    expect(mcpFormWrites(form(LIST_OPEN), { kind: "choose", to: 0 })).toEqual([UP, " "]);
    expect(mcpFormWrites(form(MANY_OPEN), { kind: "choose", to: 2 })).toEqual([DOWN, " "]);
    expect(mcpFormWrites(form(MANY_OPEN), { kind: "close" })).toEqual([LEFT]);
  });

  it("says yes or no with Space, which goes not set → Yes → No → Yes", () => {
    expect(mcpFormWrites(form(TOGGLE), { kind: "toggle", to: "No" })).toEqual([" "]);
    expect(mcpFormWrites(form(TOGGLE), { kind: "toggle", to: "Yes" })).toEqual([]);
    const unset = TOGGLE.map((line) => line.replace("Gift wrap:  Yes", "Gift wrap:  not set"));
    expect(mcpFormWrites(form(unset), { kind: "toggle", to: "No" })).toEqual([" ", " "]);
    expect(mcpFormWrites(form(TOGGLE), { kind: "unset" })).toEqual(["\x7f"]);
  });

  it("sends the form, or turns it down, from wherever the highlight is", () => {
    expect(mcpFormWrites(form(FRESH), { kind: "accept" })).toEqual([DOWN, DOWN, DOWN, "\r"]);
    expect(mcpFormWrites(form(FRESH), { kind: "decline" })).toEqual([DOWN, DOWN, DOWN, RIGHT, "\r"]);
    expect(mcpFormWrites(form(LIST_OPEN), { kind: "accept" })).toEqual([LEFT, DOWN, DOWN, "\r"]);
    expect(mcpFormWrites(form(MANY_OPEN), { kind: "accept" })).toEqual([LEFT, DOWN, DOWN, "\r"]);
    expect(mcpFormWrites(form(ON_DECLINE), { kind: "accept" })).toEqual([LEFT, "\r"]);
    expect(mcpFormWrites(form(ON_DECLINE), { kind: "decline" })).toEqual(["\r"]);
  });
});
