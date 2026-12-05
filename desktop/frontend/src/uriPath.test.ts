import { describe, expect, it } from "vitest";
import { URI } from "monaco-editor/esm/vs/base/common/uri.js";
import { uriPath } from "./path";

// What MonacoEditorImpl does with the URI FilesEditor and FileViewerContent
// pass it: parse it, then (perInstance) add the mount's id to the authority.
function modelUri(absPath: string, win: boolean) {
  const base = URI.parse(`lpm-files://${uriPath(absPath, win)}`);
  base.with({ authority: [base.authority, "r1"].filter(Boolean).join("-") });
  return base;
}

const fileName = (uri: URI) => uri.path.slice(uri.path.lastIndexOf("/") + 1);

describe("uriPath in a Monaco model URI", () => {
  const cases: [string, string, boolean][] = [
    ["POSIX", "/Users/dev/app/a.ts", false],
    ["drive", "C:\\Users\\dev\\app\\a.ts", true],
    ["drive, forward slashes", "C:/Users/dev/app/a.ts", true],
    ["WSL share", "\\\\wsl.localhost\\Ubuntu\\home\\dev\\app\\a.ts", true],
    ["network share", "\\\\server\\share\\app\\a.ts", true],
    ["network share, forward slashes", "//server/share/app/a.ts", true],
    ["POSIX double slash", "//Users/dev/app/a.ts", false],
    ["Windows host", "/@peer-a1b2c3d4\\\\server\\share\\app\\a.ts", false],
  ];

  it.each(cases)("parses a %s path and keeps its file name", (_, absPath, win) => {
    expect(fileName(modelUri(absPath, win))).toBe("a.ts");
  });

  it("gives files that differ only by a URI delimiter their own model", () => {
    const names = ["a.ts", "a#b.ts", "a?b.ts", "a%23b.ts", "a b.ts", "a%20b.ts"];
    const uris = names.map((n) => modelUri(`/Users/dev/app/${n}`, false));
    expect(uris.map(fileName)).toEqual(names);
    expect(new Set(uris.map((u) => u.toString())).size).toBe(names.length);
  });

  it("keeps two shares apart", () => {
    const a = modelUri("\\\\one\\share\\a.ts", true).toString();
    const b = modelUri("\\\\two\\share\\a.ts", true).toString();
    expect(a).not.toBe(b);
  });
});
