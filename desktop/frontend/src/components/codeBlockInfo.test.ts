import { describe, expect, it } from "vitest";
import { codeInfo } from "./codeBlockInfo";

describe("codeInfo", () => {
  it("takes the language alone when the fence names no file", () => {
    expect(codeInfo("language-ts", undefined)).toEqual({ lang: "ts" });
    expect(codeInfo(undefined, undefined)).toEqual({ lang: "" });
    expect(codeInfo("language-shell-session", "with words")).toEqual({ lang: "shell-session" });
  });

  it("reads a file on the language, in its place, or after it", () => {
    expect(codeInfo("language-ts:src/auth.ts:40", undefined)).toEqual({
      lang: "ts",
      file: { raw: "src/auth.ts", line: 40, col: 0 },
    });
    expect(codeInfo("language-src/auth.ts", undefined)).toEqual({ lang: "ts", file: { raw: "src/auth.ts", line: 0, col: 0 } });
    expect(codeInfo("language-ts", 'title="src/auth.ts"')).toEqual({ lang: "ts", file: { raw: "src/auth.ts", line: 0, col: 0 } });
    expect(codeInfo("language-rust", "src/main.rs#L12")).toEqual({ lang: "rust", file: { raw: "src/main.rs", line: 12, col: 0 } });
  });
});
