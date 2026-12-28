import { describe, expect, it } from "vitest";
import { mcpFormWrites, readMcpForm, type McpForm } from "./agentDialogMcpForm";
import { keepMcpText, withMcpText } from "./agentDialogMcpText";

// Captured from Claude Code 2.1.341 (2026-12-11): what it does with a form that
// doesn't fit, by its list, its text, its link or the width of the pane.
const RULE = "─".repeat(80);
const UP = "\x1b[A";
const DOWN = "\x1b[B";
const form = (lines: string[]) => readMcpForm(lines, (line) => line.trim().startsWith("Must be"))!;

const COUNTRIES = Array.from({ length: 63 }, (_, i) => `Country ${i + 1}`);
/** The list of countries with `at` highlighted: 30 of them show, around it. */
const list = (at: number) => {
  const top = Math.min(Math.max(at - 15, 0), COUNTRIES.length - 30);
  const below = COUNTRIES.length - top - 30;
  return [
    RULE,
    "  MCP server “asker” requests your input",
    "  Choose a country",
    "",
    "  ❯ Country*:  ▾",
    ...(top ? [`                   ↑ ${top} more`] : []),
    ...COUNTRIES.slice(top, top + 30).map((name, i) => `               ${top + i === at ? "❯" : " "} ◯ ${name}`),
    ...(below ? [`                   ↓ ${below} more`] : []),
    "",
    "    Accept    Decline",
    "",
    "  ↑/↓ to navigate · backspace to unset · space to select · esc to cancel",
  ];
};
const moved = (at: number, by: 1 | -1) => {
  const [keys] = mcpFormWrites(form(list(at)), { kind: "more", by });
  return keys.startsWith(DOWN) ? at + keys.length / DOWN.length : at - keys.length / UP.length;
};
const shown = (at: number) => {
  const names = form(list(at)).fields[0].choices!.map((choice) => choice.label);
  return [names[0], names[names.length - 1]];
};

describe("an MCP server's list longer than the screen", () => {
  it("counts the choices out of sight, apart from the fields", () => {
    expect(form(list(0))).toMatchObject({ above: 0, below: 0 });
    expect(form(list(0)).fields[0]).toMatchObject({ choicesBelow: 33 });
    expect(form(list(0)).fields[0].choicesAbove).toBeUndefined();
    expect(form(list(40)).fields[0]).toMatchObject({ choicesAbove: 25, choicesBelow: 8 });
  });

  it("turns a page at a time, down to the last choice and back up to the first", () => {
    expect(shown(0)).toEqual(["Country 1", "Country 30"]);
    const second = moved(0, 1);
    expect(shown(second)).toEqual(["Country 31", "Country 60"]);
    const last = moved(second, 1);
    expect(last).toBe(62);
    expect(shown(last)).toEqual(["Country 34", "Country 63"]);
    expect(mcpFormWrites(form(list(last)), { kind: "more", by: 1 })).toEqual([]);

    const back = moved(last, -1);
    expect(shown(back)[0]).toBe("Country 4");
    expect(moved(back, -1)).toBe(0);
    expect(mcpFormWrites(form(list(0)), { kind: "more", by: -1 })).toEqual([]);
  });
});

const note = (value: string, email: string, on: "note" | "email") => [
  RULE,
  "  MCP server “asker” requests your input",
  "  Write the welcome note",
  "",
  `  ${on === "note" ? "❯" : " "} Note*:          ${value}`,
  "                    Shown to new customers",
  `  ${on === "email" ? "❯" : " "} Contact email:  ${email}`,
  "                    Where replies go",
  ...(email === "not set" ? [] : ["                    Must be a valid email address, e.g. user@example.com"]),
  "",
  "    Accept    Decline",
  "",
  "  ↑/↓ to navigate · backspace to unset · esc to cancel",
];
const NOTE = "Welcome to the shop. We open at nine every day, and we ship on Mondays";

describe("an MCP server's text field", () => {
  it("says what a field is for apart from what is wrong with it", () => {
    const [first, email] = form(note("Type something…", "not an email", "email")).fields;
    expect(first).toMatchObject({ value: "", description: "Shown to new customers" });
    expect(first.error).toBeUndefined();
    expect(email).toMatchObject({
      description: "Where replies go",
      error: "Must be a valid email address, e.g. user@example.com",
    });
  });

  it("keeps the whole of a long text written here, whichever part the row shows", () => {
    const whole = (read: McpForm) => withMcpText("t1", read).fields[0].value;
    keepMcpText("t1", form(note("Type something…", "not set", "note")), NOTE);
    expect(whole(form(note("we ship on Mondays", "not set", "note")))).toBe(NOTE);
    expect(whole(form(note("Welcome to the shop. We open…", "not set", "email")))).toBe(NOTE);
    expect(whole(form(note(NOTE.replace("every day", "everyday"), "not set", "email")))).toBe(NOTE);
    expect(whole(form(note("Changed in the terminal", "not set", "note")))).toBe("Changed in the terminal");
    expect(whole(form(note("Type something…", "not set", "note")))).toBe("");
    const elsewhere = form(note("we ship on Mondays", "not set", "note"));
    expect(withMcpText("t2", elsewhere)).toBe(elsewhere);
  });
});

// Captured from Claude Code 2.1.358 at 131 columns: a name written in the terminal.
const NAME =
  "The big spring release with the new checkout page and saved carts and gift cards and the faster search for every shop on the plan and the old discount codes moved over";
const START = "The big spring release with the new checkout page and saved carts and gift cards and the faster search …";
const release = (name: string, on: "name" | "email") =>
  readMcpForm(
    [
      "─".repeat(131),
      "  MCP server “releases” requests your input",
      "  A few details before I tag the release.",
      "",
      `  ${on === "name" ? "❯" : " "} Release name*:   ${name}`,
      `  ${on === "email" ? "❯" : " "} Owner email*:    ${on === "email" ? "Type something…" : "not set"}`,
      "",
      "    Accept    Decline",
      "",
      "  ↑/↓ to navigate · backspace to unset · esc to cancel",
    ],
    undefined,
    131,
  )!;

describe("a long text written in the terminal", () => {
  const END = "on the plan and the old discount codes moved over";
  const field = (terminal: string, read: McpForm) => withMcpText(terminal, read).fields[0];

  it("is known by its start alone, where its field shows only the end of it", () => {
    expect(field("cut-1", release(START, "email"))).toMatchObject({ value: START, cut: true });
    expect(field("cut-1", release(END, "name"))).toMatchObject({ value: START, cut: true });
    expect(field("cut-1", release("Type something…", "name")).cut).toBeUndefined();
    expect(field("cut-1", release(END, "name")).value).toBe(END);
  });

  it("is written over whole, and reads whole from then on", () => {
    field("cut-2", release(START, "email"));
    const open = withMcpText("cut-2", release(END, "name"));
    expect(mcpFormWrites(open, { kind: "text", text: "Spring" })).toEqual(["\x7f".repeat(1000), "Spring"]);
    expect(mcpFormWrites(open, { kind: "text", text: "" })).toEqual(["\x7f".repeat(1000)]);
    keepMcpText("cut-2", open, NAME);
    expect(field("cut-2", release(END, "name"))).toMatchObject({ value: NAME, cut: undefined });
  });

  it("keeps its start when words are added to the end of it", () => {
    const open = withMcpText("cut-3", release(END, "name"));
    expect(mcpFormWrites(open, { kind: "text", text: `${END} now` })).toEqual([" now"]);
    keepMcpText("cut-3", open, `${END} now`);
    expect(field("cut-3", release(START, "email"))).toMatchObject({ value: START, cut: true });
    expect(field("cut-3", release(`${END} now`, "name"))).toMatchObject({ value: START, cut: true });
  });

  it("is not a short one that ends in three dots", () => {
    expect(release("Spring and…", "email").fields[0].cut).toBeUndefined();
  });
});

describe("an MCP server's form on a narrow screen", () => {
  const NARROW = [
    "─".repeat(51),
    "  MCP server “asker” requests your input",
    "  Where do you want the server?",
    "",
    "  ❯   Region*:",
    "        eu-west",
    "      Size*:",
    "        not set",
    "    ↓ 4 more",
    "",
    "    Accept    Decline",
    "",
    "  ↑/↓ to navigate · backspace to unset · esc to",
    "  cancel",
  ];

  it("reads a value drawn under its field, and the count of the fields below", () => {
    expect(form(NARROW)).toMatchObject({
      below: 4,
      fields: [
        { label: "Region", required: true, value: "eu-west", current: true },
        { label: "Size", required: true, value: "", current: false },
      ],
    });
    expect(form(NARROW).fields[0].description).toBeUndefined();
  });
});

describe("a link an MCP server asks to open", () => {
  it("is put back together from the rows it's drawn over", () => {
    const link = form([
      RULE,
      "  MCP server “asker” wants to open a URL",
      "",
      "  Sign in to continue",
      "",
      "  │ https://example.com/oauth/authorize?client_id=abc&redirect_uri=https%3A%2F",
      "  │ %2Fexample.com%2Fcallback&scope=read+write&state=0123456789abcdef",
      "",
      "  ❯ Accept    Decline",
      "",
      "  ←/→ to switch · esc to cancel",
    ]);
    expect(link.url).toEqual([
      "https://example.com/oauth/authorize?client_id=abc&redirect_uri=https%3A%2F%2Fexample.com%2Fcallback&scope=read+write&state=0123456789abcdef",
    ]);
  });
});
