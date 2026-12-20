import { describe, expect, it } from "vitest";
import { fileMention, mentionForms, mentionPath } from "./mentionPath";

describe("mentionPath", () => {
  it("leaves a path without whitespace as it is", () => {
    expect(mentionPath("src/weird'quote(2).ts", "claude")).toBe("src/weird'quote(2).ts");
    expect(mentionPath("a/b.md", "gemini")).toBe("a/b.md");
  });

  it("quotes a path with a space for Claude Code and other agents", () => {
    expect(mentionPath("my file.txt", "claude")).toBe('"my file.txt"');
    expect(mentionPath("dir with space/", "codex")).toBe('"dir with space/"');
    expect(mentionPath("my file.txt", null)).toBe('"my file.txt"');
  });

  it("escapes a spaced path the way Gemini CLI's picker does", () => {
    expect(mentionPath("my file (2).txt", "gemini")).toBe("my\\ file\\ \\(2\\).txt");
  });

  it("can't quote a path that holds a quote", () => {
    expect(mentionPath('say "hi" there.md', "claude")).toBe('say "hi" there.md');
  });
});

describe("mentionForms", () => {
  it("covers what each agent is sent", () => {
    for (const agent of ["claude", "codex", "gemini"]) {
      expect(mentionForms("/Users/me/My Apps/shop")).toContain(mentionPath("/Users/me/My Apps/shop", agent));
    }
  });
});

describe("fileMention", () => {
  it("shows the file's own name whatever form its path is sent in", () => {
    expect(fileMention("docs/my file.txt", "claude")).toEqual({
      text: '@"docs/my file.txt"',
      spec: { kind: "file", label: "my file.txt", detail: "docs", source: { path: "docs/my file.txt" } },
    });
    expect(fileMention("app.ts", "gemini")).toMatchObject({ text: "@app.ts", spec: { label: "app.ts", detail: undefined } });
  });
});
