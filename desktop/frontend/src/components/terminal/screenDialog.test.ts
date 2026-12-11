// @vitest-environment happy-dom
import { Terminal } from "@xterm/xterm";
import { describe, expect, it } from "vitest";
import { screenDialog } from "./screenDialog";

const RULE = "─".repeat(80);

/** The fields of a form drawn with its help text and its errors in these colors. */
async function fields(help: string, error: string) {
  const term = new Terminal({ cols: 80, rows: 24, allowProposedApi: true });
  const rows = [
    RULE,
    "  MCP server “asker” requests your input",
    "  Write the welcome note",
    "",
    "  ❯ Note*:          Type something…",
    `                    \x1b[${help}mShown to new customers\x1b[39m`,
    `                    \x1b[3;${error}mThis field is required\x1b[23;39m`,
    "    Contact email:  hello",
    `                    \x1b[${help}mWhere replies go\x1b[39m`,
    "",
    "    Accept    Decline",
    "",
    "  ↑/↓ to navigate · backspace to unset · esc to cancel",
  ];
  await new Promise<void>((done) => term.write(rows.join("\r\n"), done));
  const dialog = screenDialog(term);
  term.dispose();
  return dialog?.mcpForm?.fields.map((field) => [field.description, field.error]);
}

describe("screenDialog", () => {
  it("tells what's wrong with a field from what it's for by its red, in every color mode", async () => {
    const read = [
      ["Shown to new customers", "This field is required"],
      ["Where replies go", undefined],
    ];
    expect(await fields("38;2;153;153;153", "38;2;255;107;128")).toEqual(read);
    expect(await fields("38;5;246", "38;5;211")).toEqual(read);
    expect(await fields("38;5;241", "38;5;131")).toEqual(read);
    expect(await fields("90", "91")).toEqual(read);
  });
});
