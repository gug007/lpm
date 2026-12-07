import { describe, expect, it } from "vitest";
import { parseAgentDialog } from "./agentDialog";
import { readDialogCode } from "./agentDialogCode";
import { CLAUDE_CREATE_LONG_NAME, CLAUDE_EDIT_DIFF } from "./agentDialogTitles.fixtures";

const shown = (screen: string[]) => {
  const dialog = parseAgentDialog(screen, 80)!;
  return { lines: [...dialog.details, ...(dialog.more ?? [])], question: dialog.question };
};
const code = (no: number | null, type: "add" | "del" | "ctx", text: string) =>
  type === "del"
    ? { kind: "code", type, text, oldNo: no, newNo: null }
    : { kind: "code", type, text, oldNo: null, newNo: no };

describe("readDialogCode", () => {
  it("reads an edit Claude shows as its file's lines, the changed ones marked", () => {
    const { lines, question } = shown(CLAUDE_EDIT_DIFF);
    const read = readDialogCode(lines, question)!;
    expect(read.path).toBe("src/cart.js");
    expect(read.whole).toBe(false);
    expect(read.after).toEqual([]);
    expect(read.rows).toEqual([
      code(1, "ctx", "export function total(items) {"),
      code(2, "ctx", "  let sum = 0;"),
      code(3, "del", "  for (const item of items) sum += item.price * item.qty;"),
      code(4, "del", "  return sum;"),
      code(3, "add", "  for (const item of items) {"),
      code(4, "add", "    if (item.qty === 0) continue;"),
      code(5, "add", "    sum += item.price * item.qty;"),
      code(6, "add", "  }"),
      code(7, "add", "  return Math.round(sum * 100) / 100;"),
      code(8, "ctx", "}"),
      code(9, "ctx", ""),
      code(10, "ctx", "export function addItem(cart, item) {"),
    ]);
  });

  it("reads a new file whole, its lines unmarked", () => {
    const { lines, question } = shown(CLAUDE_CREATE_LONG_NAME);
    const read = readDialogCode(lines, question)!;
    expect(read.path).toBe("docs/notes-about-the-quarterly-shopping-cart-totals-and-rounding-rules-v2.md");
    expect(read.whole).toBe(true);
    expect(read.rows).toEqual([code(1, "ctx", "hello")]);
    expect(readDialogCode(["Create file", "a.py", "1 def f():", "2     return 1", "3"], "")!.rows).toEqual([
      code(1, "ctx", "def f():"),
      code(2, "ctx", "    return 1"),
      code(3, "ctx", ""),
    ]);
  });

  it("takes the file from the question when its title scrolled out of the rows read", () => {
    const read = readDialogCode(["40 -  a();", "40 +  b();", "41    c();"], "Do you want to make this edit to app.ts?")!;
    expect(read.path).toBe("app.ts");
    expect(read.rows.map((row) => row.kind === "code" && row.type)).toEqual(["del", "add", "ctx"]);
  });

  it("keeps a wrapped line's rest on its own row, and marks a jump between changes", () => {
    const read = readDialogCode(
      ["Edit file", "a.js", "1    one();", "2 +  const x = 'long", "wrapped rest';", "9    nine();"],
      "",
    )!;
    expect(read.rows).toEqual([
      code(1, "ctx", "  one();"),
      code(2, "add", "  const x = 'long"),
      { kind: "code", type: "add", text: "wrapped rest';", oldNo: null, newNo: null },
      { kind: "hunk", line: 9, section: "" },
      code(9, "ctx", "  nine();"),
    ]);
  });

  it("reads nothing from a dialog with no file's code, or lines it can't tell apart", () => {
    expect(readDialogCode(["Bash command", "touch b.txt", "Create b.txt"], "Do you want to proceed?")).toBeNull();
    expect(readDialogCode(["Edit file", "a.js", "1 x"], "")).toBeNull();
    expect(readDialogCode(["3 files changed"], "Do you want to proceed?")).toBeNull();
  });
});
