// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { Terminal } from "@xterm/xterm";
import { screenText } from "./screenText";
import { codexPickerView } from "../../agentModelSwitch";

async function terminal(text: string, cols = 100, rows = 20): Promise<Terminal> {
  const term = new Terminal({ cols, rows, allowProposedApi: true });
  await new Promise<void>((resolve) => term.write(text, resolve));
  return term;
}

// How Codex 0.163 leaves its model list in the cells: every row of the panel
// erased with its background color, then the number, the name and the
// description placed by column, two past the longest name. The gaps are erased
// cells, not spaces — the serialize addon writes them as erase and cursor-move
// codes, and with those stripped the list read as " X6.XGPT-5.6-TerraXOlder…"
// under a header the blank rows had cut off.
const BG = "\x1b[48;5;238m";
function panelRow(cells: Array<[number, string]>): string {
  return `${BG}\x1b[2K${cells.map(([col, text]) => `\x1b[${col}G${text}`).join("")}\x1b[0m`;
}
const MODELS: Array<[string, string]> = [
  ["GPT-6.1-Sol", "Latest workhorse model for coding and everyday work."],
  ["GPT-6-Astra (current)", "Frontier intelligence for the most demanding work."],
  ["GPT-6-Sol", "Previous generation workhorse model."],
  ["GPT-6-Luna", "Fast and affordable model for easier tasks."],
  ["GPT-5.6-Sol", "Older generation workhorse model."],
  ["GPT-5.6-Terra", "Older balanced model for straightforward work."],
  ["GPT-5.6-Luna", "Older fast and efficient model."],
  ["GPT-5.5", "Legacy coding model."],
];
const CODEX_MODEL_LIST = [
  ">_ OpenAI Codex (v0.163.0)",
  "",
  "• Model changed to gpt-6-astra max",
  "",
  panelRow([]),
  panelRow([[3, "Select Model and Effort"]]),
  panelRow([]),
  panelRow([]),
  ...MODELS.map(([name, about], i) =>
    panelRow([
      [1, i === 1 ? "›" : ""],
      [3, `${i + 1}.`],
      [6, name],
      [29, about],
    ]),
  ),
  panelRow([]),
  "enter select · esc back",
].join("\r\n");

describe("screenText", () => {
  it("reads a colored panel's blank cells as blanks", async () => {
    const text = screenText(await terminal(CODEX_MODEL_LIST), 0);
    const lines = text.split("\n");
    expect(lines).toContain("  Select Model and Effort");
    expect(lines).toContain("  6. GPT-5.6-Terra          Older balanced model for straightforward work.");
    expect(lines).toContain("› 2. GPT-6-Astra (current)  Frontier intelligence for the most demanding work.");
    expect(text).not.toMatch(/X/);
  });

  it("gives Codex's model list to the picker reader whole", async () => {
    const view = codexPickerView(screenText(await terminal(CODEX_MODEL_LIST), 0));
    expect(view?.kind).toBe("model");
    expect(view?.rows.map((r) => r.label)).toEqual(MODELS.map(([name]) => name.replace(" (current)", "")));
    expect(view?.rows.find((r) => r.selected)?.label).toBe("GPT-6-Astra");
    expect(view?.rows.find((r) => r.current)?.label).toBe("GPT-6-Astra");
  });

  it("joins a soft-wrapped row onto the one it continues, keeping the space at the edge", async () => {
    const term = await terminal("first\r\nabcdefghi jklmnopqrstu\r\nlast", 10, 6);
    expect(screenText(term, 0).split("\n")).toEqual(["first", "abcdefghi jklmnopqrstu", "last", ""]);
  });

  it("drops the cell a wide character leaves empty when it wraps whole", async () => {
    const term = await terminal("abcdefghi日本語\r\n", 10, 4);
    expect(screenText(term, 0).split("\n")[0]).toBe("abcdefghi日本語");
  });

  it("covers the screen plus the scrollback asked for", async () => {
    const lines = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`);
    const term = await terminal(lines.join("\r\n"), 40, 5);
    expect(screenText(term, 0).split("\n")).toEqual(lines.slice(-5));
    expect(screenText(term, 3).split("\n")).toEqual(lines.slice(-8));
    expect(screenText(term, 100).split("\n")).toEqual(lines);
  });

  it("follows the normal screen with the alternate one while an app has it up", async () => {
    const term = await terminal("$ vim notes\r\n\x1b[?1049h\x1b[Hhello from vim", 40, 3);
    expect(screenText(term, 0).split("\n")).toEqual(["$ vim notes", "", "", "hello from vim", "", ""]);
  });
});
