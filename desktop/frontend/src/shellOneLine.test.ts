import { describe, expect, it } from "vitest";
import { shellOneLine } from "./shellOneLine";

describe("shellOneLine", () => {
  it("joins a continued command and drops the break it ends with", () => {
    expect(shellOneLine("pnpm install \\\n  --frozen-lockfile &&\r\n  pnpm test\n").line).toBe(
      "pnpm install --frozen-lockfile && pnpm test",
    );
  });

  it("keeps the caret after what was pasted", () => {
    const text = "echo a\necho b && ls";
    expect(shellOneLine(text, "echo a\n".length)).toEqual({ line: "echo a echo b && ls", caret: 7 });
    expect(shellOneLine("ls\n")).toEqual({ line: "ls", caret: 2 });
  });
});
