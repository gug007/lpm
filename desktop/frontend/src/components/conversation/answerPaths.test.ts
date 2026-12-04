import { describe, expect, it } from "vitest";
import { hrefPath, pathPieces, spacedPath } from "./answerPaths";

const pieces = (text: string, windows = false) =>
  pathPieces(text, windows).map(({ start, end, path }) => ({ text: text.slice(start, end), ...path }));

describe("pathPieces", () => {
  it("finds an absolute path the agent wrote", () => {
    const text = "/Users/me/Projects/stories/paw-patrol/krepysh_hy.mp3";
    expect(pieces(text)).toEqual([{ text, raw: text, line: 0, col: 0, bare: false }]);
  });

  it("reads paths in prose with their positions", () => {
    expect(pieces("see src/a.ts:12:3 and ~/notes/todo.md#L4, then FileViewer.tsx")).toEqual([
      { text: "src/a.ts:12:3", raw: "src/a.ts", line: 12, col: 3, bare: false },
      { text: "~/notes/todo.md#L4", raw: "~/notes/todo.md", line: 4, col: 0, bare: false },
      { text: "FileViewer.tsx", raw: "FileViewer.tsx", line: 0, col: 0, bare: true },
    ]);
  });

  it("reads a path with Chinese names in Chinese prose", () => {
    expect(pieces("已写到/Users/me/文档/计划.md里")).toEqual([
      { text: "/Users/me/文档/计划.md", raw: "/Users/me/文档/计划.md", line: 0, col: 0, bare: false },
    ]);
  });

  it("leaves a URL's path alone", () => {
    expect(pieces("https://github.com/acme/app/blob/main/src/a.ts")).toEqual([]);
  });

  it("adds Windows paths on Windows only", () => {
    expect(pieces(String.raw`C:\app\src\a.ts`, true).map((p) => p.raw)).toEqual([String.raw`C:\app\src\a.ts`]);
    expect(pieces(String.raw`C:\app\src\a.ts`, false).some((p) => p.raw.startsWith("C:"))).toBe(false);
  });
});

describe("spacedPath", () => {
  it("reads a span that is one path with spaces", () => {
    expect(spacedPath("~/Library/Application Support/Code/User/settings.json:3")).toEqual({
      raw: "~/Library/Application Support/Code/User/settings.json",
      line: 3,
      col: 0,
      bare: false,
    });
    expect(spacedPath(String.raw`/Users/me/My\ Docs/a.pdf`)?.raw).toBe("/Users/me/My Docs/a.pdf");
  });

  it("is nothing for a path without spaces or a relative one", () => {
    expect(spacedPath("/Users/me/a.ts")).toBeNull();
    expect(spacedPath("src/My Docs/a.ts")).toBeNull();
  });
});

describe("hrefPath", () => {
  it("reads links to files as Codex writes them", () => {
    expect(hrefPath("/Users/me/app/src/a.ts:12")).toEqual({ raw: "/Users/me/app/src/a.ts", line: 12, col: 0, bare: false });
    expect(hrefPath("src/a.ts#L7C2")).toEqual({ raw: "src/a.ts", line: 7, col: 2, bare: false });
    expect(hrefPath("a.ts:3")?.raw).toBe("a.ts");
    expect(hrefPath("file:///Users/me/My%20Docs/a.pdf")?.raw).toBe("/Users/me/My Docs/a.pdf");
    expect(hrefPath("file:///C:/app/a.ts", true)?.raw).toBe("C:/app/a.ts");
    expect(hrefPath(String.raw`C:\app\a.ts`, true)?.raw).toBe(String.raw`C:\app\a.ts`);
  });

  it("leaves pages, mail and anchors to the browser", () => {
    expect(hrefPath("https://example.com/a.ts")).toBeNull();
    expect(hrefPath("http://localhost:3000")).toBeNull();
    expect(hrefPath("mailto:me@example.com")).toBeNull();
    expect(hrefPath("//cdn.example.com/a.js")).toBeNull();
    expect(hrefPath("#usage")).toBeNull();
    expect(hrefPath(String.raw`C:\app\a.ts`, false)).toBeNull();
  });
});
