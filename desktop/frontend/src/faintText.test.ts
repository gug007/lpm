import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, faintShare } from "./faintText";
import { getTerminalThemeColors, terminalThemeCssVars, terminalThemeNames } from "./terminal-themes";

const themes = terminalThemeNames.flatMap((name) => {
  const colors = getTerminalThemeColors(name);
  return colors ? [{ name, ...colors }] : [];
});

describe("faintShare", () => {
  it("is fainter than the muted gray on Claude Dark and Claude Light", () => {
    expect(faintShare("#c8c8c8", "#2b2b2b")).toBe(66);
    expect(faintShare("#3d3929", "#faf9f5")).toBe(71);
  });

  it("stays at the muted gray where a theme has no contrast to spare", () => {
    expect(faintShare("#839496", "#002b36")).toBe(76);
    expect(faintShare("rgb(1, 2, 3)", "#002b36")).toBe(76);
  });

  it.each(themes)("keeps $name readable, or no fainter than muted", ({ fg, bg }) => {
    const share = faintShare(fg, bg);
    expect(share).toBeGreaterThanOrEqual(60);
    expect(share).toBeLessThanOrEqual(76);
  });

  it.each(themes)("reaches the theme $name", (colors) => {
    const share = faintShare(colors.fg, colors.bg);
    expect(terminalThemeCssVars(colors)["--terminal-faint"]).toBe(
      `color-mix(in srgb, ${colors.fg} ${share}%, ${colors.bg})`,
    );
  });

  it("matches what the stylesheet gives the default light and dark looks", () => {
    const css = readFileSync("src/styles/globals.css", "utf8");
    const looks = [...css.matchAll(/--terminal-bg: (#\w+);\s+--terminal-fg: (#\w+);\s+--terminal-faint: .*? (\d+)%/g)];
    expect(looks).toHaveLength(2);
    for (const [, bg, fg, share] of looks) expect(Number(share)).toBe(faintShare(fg, bg));
  });
});

describe("contrast", () => {
  it("is 21 for black on white, whichever comes first", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21);
  });
});
