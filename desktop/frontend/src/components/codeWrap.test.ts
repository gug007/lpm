import { describe, expect, it } from "vitest";
import { offersWrap } from "./codeWrap";

const line = (length: number) => "x".repeat(length);

describe("offersWrap", () => {
  it("offers Wrap once a line runs past forty characters, wherever it is", () => {
    expect(offersWrap(line(40), "ts")).toBe(false);
    expect(offersWrap(line(41), "ts")).toBe(true);
    expect(offersWrap(`a\n${line(41)}\nb`, "ts")).toBe(true);
    expect(offersWrap(`a\nb\n${line(41)}`, "ts")).toBe(true);
    expect(offersWrap(`${line(40)}\n${line(40)}\n`, "ts")).toBe(false);
  });

  it("leaves words alone, which wrap already", () => {
    expect(offersWrap(line(80), "")).toBe(false);
    expect(offersWrap(line(80), "Markdown")).toBe(false);
    expect(offersWrap(line(80), "text")).toBe(false);
  });
});
