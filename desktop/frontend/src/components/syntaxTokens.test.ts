import { describe, expect, it } from "vitest";
import { fileRows } from "./diffRows";
import { tooLongToColour } from "./syntaxTokens";

describe("tooLongToColour", () => {
  it("colours an ordinary file", () => {
    expect(tooLongToColour(fileRows("const a = 1;\n".repeat(2_000)))).toBe(false);
  });

  it("leaves a file of very many lines plain", () => {
    expect(tooLongToColour(fileRows("a\n".repeat(10_000)))).toBe(true);
  });

  it("leaves a minified file plain, one line or not", () => {
    expect(tooLongToColour(fileRows("x".repeat(500_000)))).toBe(true);
  });
});
