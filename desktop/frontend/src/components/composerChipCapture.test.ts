import { describe, expect, it, vi } from "vitest";

const lastCommand = vi.hoisted(() => vi.fn());
vi.mock("./InteractivePane", () => ({
  captureInteractivePaneLog: () => "ready\nGET / 200\n",
  captureLastCommand: lastCommand,
}));

import {
  commandChip,
  pasteChip,
  readLastCommand,
  readTerminal,
  serviceChip,
  terminalChip,
  terminalPick,
} from "./composerChipCapture";
import { findChips } from "./composerChips";

describe("log chips", () => {
  it("read back from their text as the chips they were built as", () => {
    for (const { text, spec } of [terminalChip("terminal", "ready\nGET / 200", {}), serviceChip("api", "GET / 500", {})]) {
      const [found] = findChips(text, { projects: new Map(), saved: new Map() });
      expect(found.spec).toEqual({ kind: spec.kind, label: spec.label, detail: spec.detail });
    }
  });
});

describe("readTerminal", () => {
  it("stamps a capture taken again with its own time", () => {
    const first = terminalChip("api", "ready", { terminalId: "t1", lines: 40 });
    const earlier = { ...first.spec, source: { ...first.spec.source, capturedAt: 1000 } };
    const again = readTerminal(earlier, 40);
    expect(again.text).toContain("GET / 200");
    expect(again.spec.source?.capturedAt).toBeGreaterThan(1000);
  });
});

describe("a terminal's last command", () => {
  const failed = { command: "npm run build", code: 1, output: "\nbuilding\n[ERROR] no\n" };

  it("names the command and its exit code, and reads back as its chip", () => {
    const { text, spec } = commandChip(failed, "Terminal 1", "t1");
    expect(text).toBe("Last terminal command (exit code 1):\n```\n$ npm run build\n\nbuilding\n[ERROR] no\n```\n");
    expect(spec).toMatchObject({ kind: "terminal", label: "npm run build", detail: "failed · 4 lines", source: { exitCode: 1 } });
    const [found] = findChips(`Fix this: ${text}`, { projects: new Map(), saved: new Map() });
    expect(found).toMatchObject({ start: 10, spec: { label: "npm run build", detail: "failed · 4 lines" } });
  });

  it("says nothing of one that worked, and that a person stopped one", () => {
    expect(commandChip({ ...failed, code: 0 }, "Terminal 1", "t1").spec.detail).toBe("4 lines");
    expect(commandChip({ ...failed, code: 130 }, "Terminal 1", "t1").spec.detail).toBe("stopped · 4 lines");
  });

  it("is what a pick starts with, and the last lines are when there is none", () => {
    lastCommand.mockReturnValueOnce(failed);
    expect(terminalPick("Terminal 1", "t1")?.spec.label).toBe("npm run build");
    expect(terminalPick("Terminal 1", "t1")?.spec).toMatchObject({ label: "Terminal 1", source: { lines: 200 } });
  });

  it("gives way to the last lines and back under the tab's name", () => {
    const { spec } = commandChip(failed, "Terminal 1", "t1");
    const lines = readTerminal(spec, 20).spec;
    expect(lines).toMatchObject({ label: "Terminal 1", source: { terminalId: "t1", lines: 20 } });
    expect(lines.source?.exitCode).toBeUndefined();
    lastCommand.mockReturnValueOnce(failed);
    expect(readLastCommand(lines).spec.source).toMatchObject({ tab: "Terminal 1", exitCode: 1 });
    expect(() => readLastCommand(lines)).toThrow("no finished command");
  });
});

describe("pasteChip", () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i}`).join("\n");

  it("folds a paste of many lines, which says how many", () => {
    expect(pasteChip(lines(20))).toBeNull();
    expect(pasteChip(`${lines(21)}\n`)?.spec.detail).toBe("21 lines");
  });

  it("folds a long paste of few lines, which says its size too", () => {
    expect(pasteChip("x".repeat(1999))).toBeNull();
    expect(pasteChip("x".repeat(2000))?.spec).toEqual({ kind: "paste", label: "Pasted text", detail: "1 line · 2 KB" });
    expect(pasteChip(`${"x".repeat(5000)}\ny`)?.spec.detail).toBe("2 lines · 5 KB");
  });
});
