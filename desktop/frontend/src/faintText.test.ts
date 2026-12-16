import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, faintShare, mutedShare, readableOn, washed } from "./faintText";
import { mix } from "./importedTheme";
import { getTerminalThemeColors, terminalThemeCssVars, terminalThemeNames } from "./terminal-themes";

const css = readFileSync("src/styles/globals.css", "utf8");

// The tokens the stylesheet gives the app's own light or dark look.
function appLook(name: "light" | "dark"): (token: string) => string {
  const block = css.slice(css.indexOf(`[data-theme="${name}"] {`)).split("\n}")[0];
  return (token) => new RegExp(`--${token}: ([^;]+);`).exec(block)![1];
}

const APP_SURFACES = ["bg-primary", "bg-secondary", "bg-sidebar", "bg-hover", "bg-active"];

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

describe.each(["light", "dark"] as const)("the app's %s look", (name) => {
  const token = appLook(name);

  it.each(APP_SURFACES)("keeps muted text readable on %s, and quieter than secondary", (surface) => {
    const muted = contrast(token("text-muted"), token(surface));
    expect(muted).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token("text-secondary"), token(surface))).toBeGreaterThan(muted * 1.25);
  });

  it("keeps tab names readable, hovered or not", () => {
    const header = token("terminal-header");
    const text = token("terminal-header-text");
    expect(contrast(text, header)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(text, washed(header, token("terminal-header-hover")))).toBeGreaterThanOrEqual(4.5);
  });

  it("matches the gray shares the stylesheet falls back to", () => {
    expect(css).toContain("var(--terminal-muted-share, 76%)");
    expect(css).toContain("var(--terminal-secondary-share, 88%)");
    expect(mutedShare(token("terminal-fg"), token("terminal-bg"))).toBe(76);
  });
});

// Solarized's own body text is barely 4.5:1 on its background, so a gray that
// stays quieter than it can't reach that.
const LOW_CONTRAST = ["solarized-dark", "solarized-light"];

describe.each(themes)("the terminal theme $name", (colors) => {
  const { name, fg, bg, header, headerHover, headerText, tabActive } = colors;

  it("keeps tab names readable, hovered or not", () => {
    expect(contrast(headerText, header)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(headerText, washed(header, headerHover))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tabActive, header)).toBeGreaterThan(contrast(headerText, header));
  });

  it("keeps muted text readable on its background and raised panels", () => {
    const share = mutedShare(fg, bg);
    const vars = terminalThemeCssVars(colors);
    expect(vars["--terminal-muted-share"]).toBe(`${share}%`);
    expect(parseFloat(vars["--terminal-secondary-share"])).toBeGreaterThan(share);
    expect(share).toBeLessThanOrEqual(88);
    if (LOW_CONTRAST.includes(name)) return expect(share).toBe(88);
    const muted = mix(bg, fg, share / 100);
    expect(contrast(muted, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(muted, mix(bg, fg, 0.08))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("readableOn", () => {
  it("leaves a color that already reads alone", () => {
    expect(readableOn("#f6f8fa", "#57606a", "#1f2328")).toBe("#57606a");
  });

  it("settles for the strong color where nothing between reads", () => {
    expect(readableOn("#333333", "#383838", "#444444")).toBe("#444444");
  });
});
