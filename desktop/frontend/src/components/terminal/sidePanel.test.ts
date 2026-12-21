import { afterEach, describe, expect, it, vi } from "vitest";
import { Terminal } from "@xterm/xterm";
import { screenLines } from "./consoleActions";
import { screenDialog } from "./screenDialog";

vi.mock("../../../bridge/commands", () => ({ SaveTextFile: vi.fn(), SetClipboardText: vi.fn() }));

// Claude Code 2.1.353 in a wide terminal, asking next to the files it changed.
const ASK = [
  "❯ Audit the 結帳",
  "",
  "────────────────────────────────────────────────────────────",
  "  Ask · Audit",
  "",
  "  Which parts should I fix?",
  "    1. [✔] Payment",
  "           It loses orders",
  "    2. [ ] Cart",
  "           Slow on phones",
  "  ❯ 3. [ ] Type something else",
  "       Submit",
  "",
  "  ↑/↓ to navigate · space to toggle · esc to cancel",
];
const besideAPanel = (rows: string[], edge: number) =>
  rows.map((row, y) => `\x1b[${y + 1};1H${row}\x1b[${y + 1};${edge + 1}H│${y % 2 ? "" : "src/prices.js"}`).join("");

const terms: Terminal[] = [];
function drawn(data: string, cols: number): Promise<Terminal> {
  const term = new Terminal({ cols, rows: ASK.length, allowProposedApi: true });
  terms.push(term);
  return new Promise((resolve) => term.write(data, () => resolve(term)));
}
afterEach(() => terms.splice(0).forEach((term) => term.dispose()));

describe("a panel the agent draws beside its question", () => {
  it("reads the question as it does alone", async () => {
    const wide = screenDialog(await drawn(besideAPanel(ASK, 60), 110));
    expect(wide?.question).toBe("Which parts should I fix?");
    expect(wide?.submit?.label).toBe("Submit");
    expect(wide?.options.slice(0, 2).map((o) => o.label)).toEqual(["Payment", "Cart"]);
    expect(wide).toEqual(screenDialog(await drawn(ASK.join("\r\n"), 60)));
  });

  it("keeps a line that stops short of the bottom", async () => {
    const term = await drawn(besideAPanel(ASK.slice(0, 13), 60), 110);
    expect(screenLines(term)[0]).toMatch(/│src\/prices\.js$/);
  });
});
