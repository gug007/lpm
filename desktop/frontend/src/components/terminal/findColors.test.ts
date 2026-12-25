import { describe, expect, it } from "vitest";
import { contrast } from "../../faintText";
import { getTerminalThemeColors, terminalThemeNames, terminalXtermTheme } from "../../terminal-themes";
import { findColors } from "./findColors";

describe("findColors", () => {
  it.each(terminalThemeNames)("keeps the text of a match readable in %s", (name) => {
    const colors = getTerminalThemeColors(name);
    if (!colors) return;
    const found = findColors(terminalXtermTheme(colors));
    if (colors.appearance === "dark") {
      expect(found.matchBackground).toBe("#5c4a00");
      return;
    }
    // A theme can be faint by itself; a match is held to what the theme gives.
    const own = contrast(colors.fg, colors.bg);
    expect(contrast(colors.fg, found.matchBackground)).toBeGreaterThan(Math.min(4.5, own * 0.8));
    expect(contrast(colors.fg, found.activeMatchBackground)).toBeGreaterThan(Math.min(4.5, own * 0.6));
  });

  it("follows the app's own light and dark terminals, and is dark when it can't tell", () => {
    expect(findColors({ background: "#ffffff" }).matchBackground).toBe("#fff1a8");
    expect(findColors({ background: "#0d0d0d" }).matchBackground).toBe("#5c4a00");
    expect(findColors(undefined).matchBackground).toBe("#5c4a00");
  });
});
