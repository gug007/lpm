import type * as monacoNs from "monaco-editor";
import { describe, expect, it } from "vitest";
import { lineAt } from "./lineAnchor";

const side = (tops: number[]) => ({
  getModel: () => ({ getLineCount: () => tops.length }) as monacoNs.editor.ITextModel,
  getTopForLineNumber: (line: number) => tops[line - 1],
});

describe("lineAt", () => {
  it("finds the line drawn at an offset", () => {
    const s = side([0, 20, 40, 60]);
    expect(lineAt(s, 0)).toBe(1);
    expect(lineAt(s, 19)).toBe(1);
    expect(lineAt(s, 20)).toBe(2);
    expect(lineAt(s, 500)).toBe(4);
  });

  it("skips past lines folded away to the line drawn below them", () => {
    const s = side([0, 20, 44, 44, 44, 64]);
    expect(lineAt(s, 50)).toBe(5);
    expect(lineAt(s, 64)).toBe(6);
  });

  it("finds nothing in a file with no model", () => {
    expect(lineAt({ getModel: () => null, getTopForLineNumber: () => 0 }, 10)).toBe(0);
  });
});
