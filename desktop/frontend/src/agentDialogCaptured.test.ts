import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog, type AgentDialog, type AgentDialogOption } from "./agentDialog";
import screens from "./agentDialogCaptured.fixtures.json";
import { coverKey } from "./agentDialogCover";
import { lackingRows } from "./agentDialogFold";

// Screens of Claude Code 2.1.358 (2026-12-28), what stood above the dialog and blank rows
// in a row cut, with what they read as here and in agent_dialog_captured_tests.rs.
const shown = (o: AgentDialogOption) =>
  `${o.selected ? "❯ " : ""}${o.key === "\t" ? "Tab" : o.key}. ${o.checked === undefined ? "" : o.checked ? "[x] " : "[ ] "}${o.label}` +
  `${o.description ? ` — ${o.description}` : ""}${o.input ? ` = "${o.text}"` : ""}`;

function reads(dialog: AgentDialog | null) {
  if (!dialog) return null;
  const options = [...dialog.options, ...(dialog.submit ? [dialog.submit] : [])];
  return {
    question: dialog.question,
    details: [...dialog.details, ...(dialog.more ?? [])],
    remarks: dialog.remarks ?? [],
    options: options.map(shown),
    keys: options.map((option) => answerKeys(dialog, option)),
    fields: (dialog.mcpForm?.fields ?? []).map(
      (f) => `${f.current ? "❯ " : ""}${f.label}${f.kind ? ` (${f.kind})` : ""}: ${f.value}`,
    ),
    folded: dialog.folded ?? 0,
    unlisted: dialog.unlisted ?? 0,
  };
}

describe("a screen of Claude Code", () => {
  it.each(screens)("with $name", ({ cols, rows, ...screen }) => {
    expect(reads(parseAgentDialog(rows, cols))).toEqual(screen.reads);
    expect(lackingRows(rows)).toBe(screen.lacks);
    expect(coverKey(rows)).toBe(screen.cover);
  });

  it.each(screens)("with $name, everything drawn alike", ({ cols, rows, reads: read }) => {
    for (const ink of [() => undefined, () => "0/0/0"]) expect(reads(parseAgentDialog(rows, cols, undefined, ink))).toEqual(read);
  });

  it("that may show the question itself is never left with Esc, only a command's own", () => {
    const asked = screens.filter(({ name, cols, rows }) => !name.startsWith("/") && parseAgentDialog(rows, cols));
    for (const { rows } of asked) expect(coverKey(rows)).toBeNull();
  });
});
