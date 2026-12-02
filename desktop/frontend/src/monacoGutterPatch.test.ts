import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { GUTTER, clampGutterLookups } from "../vite-monaco-gutter";

const gutterPath = createRequire(import.meta.url)
  .resolve("monaco-editor/esm/vs/editor/browser/widget/diffEditor/utils/editorGutter.js")
  .replaceAll("\\", "/");
const shipped = readFileSync(gutterPath, "utf8");

function clampedBottom(patched: string) {
  const helper = patched.slice(patched.lastIndexOf("function lpmClampedBottom"));
  return new Function(`${helper}\nreturn lpmClampedBottom;`)() as (
    editor: unknown,
    lineNumber: number,
    includeViewZones: boolean,
  ) => number;
}

describe("clampGutterLookups", () => {
  it("finds Monaco's gutter where the plugin looks for it", () => {
    expect(GUTTER.test(gutterPath)).toBe(true);
  });

  it("routes both of the gutter's bottom lookups through the clamp", () => {
    const patched = clampGutterLookups(shipped);
    expect(patched).not.toContain("this._editor.getBottomForLineNumber(");
    expect(patched.split("lpmClampedBottom(this._editor, ")).toHaveLength(3);
  });

  it("asks for the last line instead of one past the end of a shorter file", () => {
    const lookup = clampedBottom(clampGutterLookups(shipped));
    const getBottomForLineNumber = vi.fn((line: number) => line * 10);
    const editor = { getBottomForLineNumber, getModel: () => ({ getLineCount: () => 103 }) };
    expect(lookup(editor, 120, true)).toBe(1030);
    expect(lookup(editor, 50, false)).toBe(500);
    expect(getBottomForLineNumber.mock.calls).toEqual([
      [103, true],
      [50, false],
    ]);
  });

  it("fails the build when Monaco's gutter code changes", () => {
    expect(() => clampGutterLookups("export {};")).toThrow("vite-monaco-gutter.ts");
  });
});
