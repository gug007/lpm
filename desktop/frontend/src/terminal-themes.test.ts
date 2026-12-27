import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ansiColors } from "./components/terminal-colors";
import { contrast } from "./faintText";
import {
  getTerminalThemeColors,
  terminalAnsiColors,
  terminalThemeCssVars,
  terminalThemeNames,
  terminalXtermTheme,
} from "./terminal-themes";

const dark = terminalThemeNames.flatMap((name) => {
  const colors = getTerminalThemeColors(name);
  return colors?.appearance === "dark" ? [{ name, colors }] : [];
});

describe("a dark theme's own colors", () => {
  it("has seven of them, no two the same", () => {
    const palettes = dark.map(({ colors }) => JSON.stringify(colors.ansi));
    expect(palettes).toHaveLength(7);
    expect(new Set([...palettes, JSON.stringify(ansiColors)]).size).toBe(8);
  });

  it.each(dark)("keeps red, green and yellow readable in $name", ({ colors }) => {
    const { red, green, yellow } = colors.ansi!;
    for (const color of [red, green, yellow]) expect(contrast(color, colors.bg)).toBeGreaterThanOrEqual(3);
  });

  it.each(dark)("reaches terminals and drawn output in $name", ({ colors }) => {
    expect(terminalXtermTheme(colors)).toMatchObject(colors.ansi!);
    const vars = terminalThemeCssVars(colors);
    expect(vars["--terminal-ansi-2"]).toBe(colors.ansi!.green);
    expect(vars["--terminal-ansi-15"]).toBe(colors.ansi!.brightWhite);
  });

  it("leaves Default on the shared palette", () => {
    expect(terminalAnsiColors(getTerminalThemeColors("default"))).toBe(ansiColors);
  });

  it.each([
    "ios/Sources/LpmMobile/TerminalTheme.swift",
    "android/core/web/src/main/kotlin/cx/lpm/mobile/core/web/TerminalTheme.kt",
  ])("is the same on the phone, in %s", (path) => {
    const phone = readFileSync(`../../mobile/${path}`, "utf8").replace(/"\s*\+\s*"/g, "");
    for (const { colors } of dark) expect(phone).toContain(`"${Object.values(colors.ansi!).join(" ")}"`);
    expect(phone).toContain(`"${Object.values(ansiColors).join(" ")}"`);
  });
});
