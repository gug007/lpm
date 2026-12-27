import { describe, expect, it } from "vitest";
import { diffOffersWrap, offersWrap } from "./codeWrap";

const line = (length: number) => "x".repeat(length);

describe("offersWrap", () => {
  it("offers Wrap once a line runs past forty characters, wherever it is", () => {
    expect(offersWrap(line(40), "ts")).toBe(false);
    expect(offersWrap(line(41), "ts")).toBe(true);
    expect(offersWrap(`a\n${line(41)}\nb`, "ts")).toBe(true);
    expect(offersWrap(`a\nb\n${line(41)}`, "ts")).toBe(true);
    expect(offersWrap(`${line(40)}\n${line(40)}\n`, "ts")).toBe(false);
  });

  it("offers it for a diff by its code, not its signs or what a hunk is headed", () => {
    expect(diffOffersWrap(`@@ -1 +1 @@ ${line(60)}\n-a\n+${line(40)}\n ${line(40)}`)).toBe(false);
    expect(diffOffersWrap(`@@ -1 +1 @@\n-a\n+${line(41)}`)).toBe(true);
  });

  it("leaves words alone, which wrap already", () => {
    expect(offersWrap(line(80), "")).toBe(false);
    expect(offersWrap(line(80), "Markdown")).toBe(false);
    expect(offersWrap(line(80), "text")).toBe(false);
  });
});
