import type { Plugin } from "vite";

// Monaco's diff gutter (the Revert Block arrows) lays out its rows from the last
// diff, which stays stale until the next one is computed. After an edit that
// makes the file shorter, a hunk can end past the new last line, and looking up
// that line threw "Illegal value for lineNumber". Monaco checks the line count
// for the row's top; this clamps its two bottom lookups the same way.
export const GUTTER = /\/monaco-editor\/esm\/vs\/editor\/browser\/widget\/diffEditor\/utils\/editorGutter\.js$/;
const LOOKUP = "this._editor.getBottomForLineNumber(";
const LOOKUPS = 2;
const CLAMPED = `
function lpmClampedBottom(editor, lineNumber, includeViewZones) {
    return editor.getBottomForLineNumber(Math.min(lineNumber, editor.getModel().getLineCount()), includeViewZones);
}
`;

export function clampGutterLookups(code: string): string {
  const parts = code.split(LOOKUP);
  if (parts.length !== LOOKUPS + 1) {
    throw new Error("Monaco's diff gutter changed; recheck the patch in vite-monaco-gutter.ts");
  }
  return parts.join("lpmClampedBottom(this._editor, ") + CLAMPED;
}

export function monacoGutter(): Plugin {
  let build = false;
  let patched = false;
  return {
    name: "monaco-gutter",
    configResolved(config) {
      build = config.command === "build";
    },
    transform(code, id) {
      if (!GUTTER.test(id.split("?")[0])) return;
      patched = true;
      return { code: clampGutterLookups(code), map: null };
    },
    buildEnd(error) {
      if (build && !error && !patched) {
        this.error("Monaco's diff gutter wasn't in the build; recheck the path in vite-monaco-gutter.ts");
      }
    },
  };
}
