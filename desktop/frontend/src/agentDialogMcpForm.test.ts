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
// The rows drawn red.
const wrong = (line: string) => line.trim() === "This field is required";
const form = (lines: string[]) => readMcpForm(lines, wrong)!;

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

  // Claude Code 2.1.345, at 100 and 50 columns (2026-12-11).
  it("reads every paragraph of the server's message, none of them as a field", () => {
    const fields = FRESH.slice(FRESH.indexOf(""));
    const asked = form([...HEAD.slice(0, 2), "  We need a few details.", "", "  Please fill in the following:", ...fields]);
    expect(asked.message).toBe("We need a few details. Please fill in the following:");
    expect(asked.fields.map((field) => field.label)).toEqual(["Colour", "Size", "Gift wrap"]);
    expect(mcpFormWrites(asked, { kind: "accept" })).toEqual([DOWN.repeat(3), "\r"]);

    const warned = form([
      ...HEAD.slice(0, 2),
      "  Delete the staging database?",
      "",
      "  This can't be undone:",
      "",
      "    Accept  ❯ Decline",
      "",
      "  ↑/↓ to navigate · esc to cancel",
    ]);
    expect(warned).toMatchObject({ message: "Delete the staging database? This can't be undone:", fields: [], button: "decline" });
  });

  it("reads a form whose hint breaks after a space", () => {
    const hint = ["  ↑/↓ to navigate · backspace to unset · esc to ", "  cancel"];
    expect(readMcpForm([...FRESH.slice(0, -1), ...hint])?.fields).toHaveLength(3);
  });

  it("is a dialog of its own, still the same one as it's filled in, but not once it says what's wrong", () => {
    const fresh = parseAgentDialog(FRESH, 80)!;
    expect(fresh.question).toBe("Tell me about your order");
    expect(fresh.options).toEqual([]);
    expect(sameDialog(fresh, parseAgentDialog(TOGGLE, 80))).toBe(true);
    expect(sameDialog(fresh, parseAgentDialog(REQUIRED, 80, wrong))).toBe(false);
  });

  it("goes to a field, past an open list and off Decline", () => {
    expect(mcpFormWrites(form(FRESH), { kind: "field", to: 2 })).toEqual([DOWN + DOWN]);
    expect(mcpFormWrites(form(LIST_OPEN), { kind: "field", to: 0 })).toEqual([LEFT, UP]);
    expect(mcpFormWrites(form(ON_DECLINE), { kind: "field", to: 0 })).toEqual([LEFT, UP.repeat(3)]);
    expect(mcpFormWrites(form(ON_DECLINE), { kind: "field", to: -1 })).toEqual([LEFT, UP.repeat(4)]);
  });

  it("refuses a field past the one beyond either end", () => {
    const shown = form(FRESH);
    for (const to of [-2, shown.fields.length + 1, 1.5, Number.MAX_SAFE_INTEGER]) {
      expect(mcpFormWrites(shown, { kind: "field", to })).toEqual([]);
    }
  });

  it("types over a text field's words, all it could hold", () => {
    expect(mcpFormWrites(form(FRESH), { kind: "text", text: "teal" })).toEqual(["teal"]);
    expect(mcpFormWrites(form(REQUIRED), { kind: "text", text: "teal" })).toEqual(["\x7f".repeat(1000), "teal"]);
    expect(mcpFormWrites(form(TOGGLE), { kind: "text", text: "teal" })).toEqual([]);
    // As the Mac takes it from a phone: one line, no control keys, and no space
    // at either end.
    expect(mcpFormWrites(form(FRESH), { kind: "text", text: "two\nlines\x1b[A" })).toEqual(["two lines[A"]);
    expect(mcpFormWrites(form(FRESH), { kind: "text", text: " hello \n" })).toEqual(["hello"]);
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
    expect(mcpFormWrites(form(FRESH), { kind: "accept" })).toEqual([DOWN.repeat(3), "\r"]);
    expect(mcpFormWrites(form(FRESH), { kind: "decline" })).toEqual([DOWN.repeat(3), RIGHT, "\r"]);
    expect(mcpFormWrites(form(LIST_OPEN), { kind: "accept" })).toEqual([LEFT, DOWN + DOWN, "\r"]);
    expect(mcpFormWrites(form(MANY_OPEN), { kind: "accept" })).toEqual([LEFT, DOWN + DOWN, "\r"]);
    expect(mcpFormWrites(form(ON_DECLINE), { kind: "accept" })).toEqual([LEFT, "\r"]);
    expect(mcpFormWrites(form(ON_DECLINE), { kind: "decline" })).toEqual(["\r"]);
  });
});

// Captured from Claude Code 2.1.340 in an 80-column pane (2026-12-09), where the
// hint reads the other way round, a field's description sits faint under it, a
// request may have no fields at all, and a server may ask to open a link.
const HINT_340 = "  ↑/↓ to navigate · Backspace to unset · Esc to cancel";
const ORDER_HEAD = [RULE, "  MCP server “asker” requests your input", "  Fill in your order details", ""];
const ORDER = [
  ...ORDER_HEAD,
  "  ❯ Name*:      Type something…",
  "                Who the order is for",
  "                This field is required",
  "    Size*:      not set",
  "                This field is required",
  "    Quantity:   not set",
  "    Gift wrap:  not set",
  "    Extras:     not set",
  "",
  "    Accept    Decline",
  "",
  HINT_340,
];
const EXTRAS_OPEN = [
  ...ORDER_HEAD,
  "    Name*:      Ada Lovelace",
  "                Who the order is for",
  "    Size*:      L",
  "    Quantity:   2",
  "    Gift wrap:  Yes",
  "  ❯ Extras:     ▾",
  "                  ☒ Card",
  "                  ☐ Ribbon",
  "                ❯ ☒ Bow",
  "",
  "    Accept    Decline",
  "",
  "  ↑/↓ to navigate · Backspace to unset · Space to toggle · Esc to cancel",
];
const CONFIRM = [
  RULE,
  "  MCP server “asker” requests your input",
  "  Delete the staging database?",
  "",
  "    Accept  ❯ Decline",
  "",
  "  ↑/↓ to navigate · Esc to cancel",
];
const OPEN_URL = [
  RULE,
  "  MCP server “asker” wants to open a URL",
  "",
  "  Sign in to the shop admin to continue",
  "",
  "  https://example.com/login",
  "",
  "  ❯ Accept    Decline",
  "",
  "  ←/→ to switch · Esc to cancel",
];

describe("an MCP server's request in Claude Code 2.1.340", () => {
  it("tells a field's description from what's wrong with it", () => {
    const order = form(ORDER);
    expect(order.message).toBe("Fill in your order details");
    expect(order.fields[0]).toEqual({
      label: "Name",
      required: true,
      value: "",
      current: true,
      kind: "text",
      description: "Who the order is for",
      error: "This field is required",
    });
    expect(order.fields[1]).toMatchObject({ label: "Size", error: "This field is required" });
    expect(order.fields[1].description).toBeUndefined();
    const extras = form(EXTRAS_OPEN).fields;
    expect(extras[0]).toMatchObject({ value: "Ada Lovelace", description: "Who the order is for" });
    expect(extras[0].error).toBeUndefined();
    expect(extras[4]).toMatchObject({ kind: "list", many: true, value: "Card, Bow" });
    expect(mcpFormWrites(form(EXTRAS_OPEN), { kind: "choose", to: 1 })).toEqual([UP, " "]);
  });

  it("stays the same dialog when the highlight leaves a described field", () => {
    const fresh = ORDER.filter((line) => !line.includes("required"));
    const onSize = fresh.map((line) =>
      line.replace("  ❯ Name*:", "    Name*:").replace("    Size*:      not set", "  ❯ Size*:      ▸ not set"),
    );
    expect(sameDialog(parseAgentDialog(fresh, 80), parseAgentDialog(onSize, 80))).toBe(true);
  });

  it("asks a question with no fields, answered with Accept or Decline", () => {
    const confirm = form(CONFIRM);
    expect(confirm).toMatchObject({ message: "Delete the staging database?", fields: [], button: "decline" });
    expect(parseAgentDialog(CONFIRM, 80)?.question).toBe("Delete the staging database?");
    expect(mcpFormWrites(confirm, { kind: "accept" })).toEqual([LEFT, "\r"]);
    expect(mcpFormWrites(confirm, { kind: "decline" })).toEqual(["\r"]);
  });

  it("asks to open a link, shown whole", () => {
    const link = form(OPEN_URL);
    expect(link).toMatchObject({
      server: "asker",
      message: "Sign in to the shop admin to continue",
      url: ["https://example.com/login"],
      fields: [],
      button: "accept",
    });
    expect(mcpFormWrites(link, { kind: "accept" })).toEqual(["\r"]);
    expect(mcpFormWrites(link, { kind: "decline" })).toEqual([RIGHT, "\r"]);
  });
});

// Captured from Claude Code 2.1.341 in a 96-column pane (2026-12-10), which
// writes its key hints in lower case.
const LOWER = "  ↑/↓ to navigate · backspace to unset";
const profile = (fields: string[], hint: string) => [
  RULE,
  "  MCP server “qa-forms” requests your input",
  "  Tell us about your project",
  "",
  ...fields,
  "",
  "    Accept    Decline",
  "",
  hint,
];
const PROFILE = profile(
  [
    "  ❯ Project name*:      Type something…",
    "                        What it is called",
    "    Language*:          not set",
    "    Public repository:  not set",
    "    Stars:              not set",
  ],
  `${LOWER} · esc to cancel`,
);
const ON_LANGUAGE = profile(
  [
    "    Project name*:      not set",
    "  ❯ Language*:          ▸ not set",
    "    Public repository:  not set",
    "    Stars:              not set",
  ],
  `${LOWER} · → to expand · esc to cancel`,
);
const ON_PUBLIC = profile(
  [
    "    Project name*:      not set",
    "    Language*:          not set",
    "  ❯ Public repository:  not set",
    "    Stars:              not set",
  ],
  `${LOWER} · space to toggle · esc to cancel`,
);

describe("an MCP server's request in Claude Code 2.1.341", () => {
  it("is read with its hints in lower case", () => {
    const name = form(PROFILE);
    expect(name.fields.map((field) => field.label)).toEqual(["Project name", "Language", "Public repository", "Stars"]);
    expect(name.fields[0]).toMatchObject({ required: true, value: "", current: true, kind: "text", description: "What it is called" });
    expect(parseAgentDialog(PROFILE, 96)?.mcpForm?.server).toBe("qa-forms");
    expect(form(ON_LANGUAGE).fields[1]).toMatchObject({ current: true, kind: "list", value: "" });
    expect(form(ON_PUBLIC).fields[2]).toMatchObject({ current: true, kind: "toggle" });
    expect(mcpFormWrites(form(ON_PUBLIC), { kind: "toggle", to: "No" })).toEqual([" ", " "]);
  });

  it("asks a question with no fields, or to open a link", () => {
    const confirm = [RULE, "  MCP server “qa-forms” requests your input", "  Delete the cache folder?", "", "    Accept  ❯ Decline", "", "  ↑/↓ to navigate · esc to cancel"];
    expect(form(confirm)).toMatchObject({ message: "Delete the cache folder?", fields: [], button: "decline" });
    const link = [RULE, "  MCP server “qa-forms” wants to open a URL", "", "  Sign in to the test service", "", "  https://example.com/qa-login", "", "  ❯ Accept    Decline", "", "  ←/→ to switch · esc to cancel"];
    expect(form(link)).toMatchObject({ url: ["https://example.com/qa-login"], button: "accept" });
  });
});
