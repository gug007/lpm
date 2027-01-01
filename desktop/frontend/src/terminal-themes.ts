import type { ITheme } from "@xterm/xterm";
import { DARK_HOVER, LIGHT_HOVER, ansiColors } from "./components/terminal-colors";
import { faintShare, mutedShare, readableOn, washed } from "./faintText";
import { importedThemeColors, isImportedTheme, type ImportedTerminalTheme } from "./importedTheme";

export const terminalThemeNames = [
  "default",
  "one-dark",
  "monokai",
  "dracula",
  "nord",
  "solarized-dark",
  "github-dark",
  "claude-dark",
  "github-light",
  "solarized-light",
  "claude-light",
  "imported",
] as const;

export type TerminalThemeName = (typeof terminalThemeNames)[number];

export type TerminalAppearance = "light" | "dark";

export type AnsiPalette = { readonly [K in keyof typeof ansiColors]: string };

export function isTerminalThemeName(value: string | undefined): value is TerminalThemeName {
  return !!value && terminalThemeNames.includes(value as TerminalThemeName);
}

const labels: Readonly<Record<TerminalThemeName, string>> = {
  default: "Default",
  "one-dark": "One Dark",
  monokai: "Monokai",
  dracula: "Dracula",
  nord: "Nord",
  "solarized-dark": "Solarized Dark",
  "github-dark": "GitHub Dark",
  "claude-dark": "Claude Dark",
  "github-light": "GitHub Light",
  "solarized-light": "Solarized Light",
  "claude-light": "Claude Light",
  imported: "Imported",
};

export function terminalThemeLabel(name: TerminalThemeName): string {
  return name === "imported" && imported ? imported.name : labels[name];
}

// The look brought over from another terminal, as settings hold it; the
// "imported" theme draws it. Set by the settings store whenever they change.
let imported: ImportedTerminalTheme | null = null;
let importedColors: TerminalThemeColors | null = null;

export function setImportedTheme(spec: unknown): void {
  const next = isImportedTheme(spec) ? spec : null;
  if (next === imported || JSON.stringify(next) === JSON.stringify(imported)) return;
  imported = next;
  importedColors = next ? withReadableHeader(importedThemeColors(next)) : null;
}

export function hasImportedTheme(): boolean {
  return imported !== null;
}

export interface TerminalThemeColors {
  appearance: TerminalAppearance;
  bg: string;
  fg: string;
  selection: string;
  cursor: string;
  header: string;
  headerText: string;
  headerHover: string;
  headerActive: string;
  tabActive: string;
  // Black to bright white, in that order. Unset, the shared palette, which is
  // tuned for a dark background.
  ansi?: AnsiPalette;
}

type BuiltInTheme = Exclude<TerminalThemeName, "default" | "imported">;

const palettes: Readonly<Record<BuiltInTheme, TerminalThemeColors>> = {
  "one-dark": {
    appearance: "dark", ...DARK_HOVER,
    bg: "#282c34", fg: "#abb2bf", selection: "#3e4451", cursor: "#528bff",
    header: "#21252b", headerText: "#636d83", tabActive: "#abb2bf",
    ansi: {
      black: "#21252b", red: "#e06c75", green: "#98c379", yellow: "#e5c07b",
      blue: "#61afef", magenta: "#c678dd", cyan: "#56b6c2", white: "#abb2bf",
      brightBlack: "#767676", brightRed: "#e06c75", brightGreen: "#98c379", brightYellow: "#e5c07b",
      brightBlue: "#61afef", brightMagenta: "#c678dd", brightCyan: "#56b6c2", brightWhite: "#d7dae0",
    },
  },
  monokai: {
    appearance: "dark", ...DARK_HOVER,
    bg: "#272822", fg: "#f8f8f2", selection: "#49483e", cursor: "#f8f8f0",
    header: "#1e1f1c", headerText: "#75715e", tabActive: "#f8f8f2",
    ansi: {
      black: "#272822", red: "#f92672", green: "#a6e22e", yellow: "#f4bf75",
      blue: "#66d9ef", magenta: "#ae81ff", cyan: "#a1efe4", white: "#f8f8f2",
      brightBlack: "#75715e", brightRed: "#f92672", brightGreen: "#a6e22e", brightYellow: "#f4bf75",
      brightBlue: "#66d9ef", brightMagenta: "#ae81ff", brightCyan: "#a1efe4", brightWhite: "#f9f8f5",
    },
  },
  dracula: {
    appearance: "dark", ...DARK_HOVER,
    bg: "#282a36", fg: "#f8f8f2", selection: "#44475a", cursor: "#f8f8f2",
    header: "#21222c", headerText: "#6272a4", tabActive: "#f8f8f2",
    ansi: {
      black: "#21222c", red: "#ff5555", green: "#50fa7b", yellow: "#f1fa8c",
      blue: "#bd93f9", magenta: "#ff79c6", cyan: "#8be9fd", white: "#f8f8f2",
      brightBlack: "#6272a4", brightRed: "#ff6e6e", brightGreen: "#69ff94", brightYellow: "#ffffa5",
      brightBlue: "#d6acff", brightMagenta: "#ff92df", brightCyan: "#a4ffff", brightWhite: "#ffffff",
    },
  },
  // Nord's comment gray stands in for its bright black, which barely shows on its
  // background.
  nord: {
    appearance: "dark", ...DARK_HOVER,
    bg: "#2e3440", fg: "#d8dee9", selection: "#434c5e", cursor: "#d8dee9",
    header: "#272c36", headerText: "#616e88", tabActive: "#d8dee9",
    ansi: {
      black: "#3b4252", red: "#bf616a", green: "#a3be8c", yellow: "#ebcb8b",
      blue: "#81a1c1", magenta: "#b48ead", cyan: "#88c0d0", white: "#e5e9f0",
      brightBlack: "#616e88", brightRed: "#bf616a", brightGreen: "#a3be8c", brightYellow: "#ebcb8b",
      brightBlue: "#81a1c1", brightMagenta: "#b48ead", brightCyan: "#8fbcbb", brightWhite: "#eceff4",
    },
  },
  // Solarized's bright black is this background, so it takes the comment tone.
  "solarized-dark": {
    appearance: "dark", ...DARK_HOVER,
    bg: "#002b36", fg: "#839496", selection: "#073642", cursor: "#839496",
    header: "#001f27", headerText: "#586e75", tabActive: "#93a1a1",
    ansi: {
      black: "#073642", red: "#dc322f", green: "#859900", yellow: "#b58900",
      blue: "#268bd2", magenta: "#d33682", cyan: "#2aa198", white: "#eee8d5",
      brightBlack: "#586e75", brightRed: "#cb4b16", brightGreen: "#586e75", brightYellow: "#657b83",
      brightBlue: "#839496", brightMagenta: "#6c71c4", brightCyan: "#93a1a1", brightWhite: "#fdf6e3",
    },
  },
  "github-dark": {
    appearance: "dark", ...DARK_HOVER,
    bg: "#0d1117", fg: "#c9d1d9", selection: "#1f2937", cursor: "#c9d1d9",
    header: "#161b22", headerText: "#484f58", tabActive: "#c9d1d9",
    ansi: {
      black: "#484f58", red: "#ff7b72", green: "#3fb950", yellow: "#d29922",
      blue: "#58a6ff", magenta: "#bc8cff", cyan: "#39c5cf", white: "#b1bac4",
      brightBlack: "#6e7681", brightRed: "#ffa198", brightGreen: "#56d364", brightYellow: "#e3b341",
      brightBlue: "#79c0ff", brightMagenta: "#d2a8ff", brightCyan: "#56d4dd", brightWhite: "#ffffff",
    },
  },
  "claude-dark": {
    appearance: "dark", ...DARK_HOVER,
    bg: "#2b2b2b", fg: "#c8c8c8", selection: "#484848", cursor: "#c8c8c8",
    header: "#252525", headerText: "#8a8a8a", tabActive: "#d4d4d4",
    ansi: {
      black: "#1f1f1f", red: "#e0796f", green: "#93b77e", yellow: "#d6b26a",
      blue: "#8ab4d8", magenta: "#c79bd1", cyan: "#7fbfb8", white: "#c8c8c8",
      brightBlack: "#8a8a8a", brightRed: "#f09a8c", brightGreen: "#b0d29b", brightYellow: "#ecca86",
      brightBlue: "#a9cdec", brightMagenta: "#ddb7e5", brightCyan: "#9dd8d1", brightWhite: "#f5f4ef",
    },
  },
  "github-light": {
    appearance: "light", ...LIGHT_HOVER,
    bg: "#ffffff", fg: "#1f2328", selection: "rgba(9,105,218,0.2)", cursor: "#0969da",
    header: "#f6f8fa", headerText: "#57606a", tabActive: "#1f2328",
    ansi: {
      black: "#24292f", red: "#cf222e", green: "#116329", yellow: "#4d2d00",
      blue: "#0969da", magenta: "#8250df", cyan: "#1b7c83", white: "#6e7781",
      brightBlack: "#57606a", brightRed: "#a40e26", brightGreen: "#1a7f37", brightYellow: "#633c01",
      brightBlue: "#218bff", brightMagenta: "#a475f9", brightCyan: "#3192aa", brightWhite: "#8c959f",
    },
  },
  // Solarized's own accents; its white and bright white are its background
  // tones, which would vanish here, so they take its body text tones instead.
  "solarized-light": {
    appearance: "light", ...LIGHT_HOVER,
    bg: "#fdf6e3", fg: "#657b83", selection: "#eee8d5", cursor: "#586e75",
    header: "#eee8d5", headerText: "#586e75", tabActive: "#073642",
    ansi: {
      black: "#073642", red: "#dc322f", green: "#859900", yellow: "#b58900",
      blue: "#268bd2", magenta: "#d33682", cyan: "#2aa198", white: "#657b83",
      brightBlack: "#002b36", brightRed: "#cb4b16", brightGreen: "#586e75", brightYellow: "#657b83",
      brightBlue: "#839496", brightMagenta: "#6c71c4", brightCyan: "#93a1a1", brightWhite: "#586e75",
    },
  },
  "claude-light": {
    appearance: "light", ...LIGHT_HOVER,
    bg: "#faf9f5", fg: "#3d3929", selection: "rgba(193,95,60,0.18)", cursor: "#c15f3c",
    header: "#f0eee6", headerText: "#6b6658", tabActive: "#3d3929",
    ansi: {
      black: "#3d3929", red: "#b8312f", green: "#2e7d32", yellow: "#8a6100",
      blue: "#3061a8", magenta: "#9b3d8a", cyan: "#19767a", white: "#6b6658",
      brightBlack: "#7d786a", brightRed: "#c15f3c", brightGreen: "#3d8b3d", brightYellow: "#a07000",
      brightBlue: "#4a7cc2", brightMagenta: "#b0559e", brightCyan: "#2a8a8f", brightWhite: "#8f8a7c",
    },
  },
};

// Themes tend to set their tab names in their comment color, too faint at this
// size, so the header text is lifted until it reads on a tab being hovered.
function withReadableHeader(colors: TerminalThemeColors): TerminalThemeColors {
  const hovered = washed(colors.header, colors.headerHover);
  return { ...colors, headerText: readableOn(hovered, colors.headerText, colors.tabActive) };
}

const themes = Object.fromEntries(
  Object.entries(palettes).map(([name, colors]) => [name, withReadableHeader(colors)]),
) as Record<BuiltInTheme, TerminalThemeColors>;

export function getTerminalThemeColors(name: TerminalThemeName): TerminalThemeColors | null {
  if (name === "default") return null;
  if (name === "imported") return importedColors;
  return themes[name] ?? null;
}

// Default has no look of its own: it is the app's, light or dark with it.
export function terminalThemeAppearance(name: TerminalThemeName): TerminalAppearance | null {
  return getTerminalThemeColors(name)?.appearance ?? null;
}

export function terminalAnsiColors(colors: TerminalThemeColors | null): AnsiPalette {
  return colors?.ansi ?? ansiColors;
}

export function terminalXtermTheme(colors: TerminalThemeColors): ITheme {
  return {
    background: colors.bg,
    foreground: colors.fg,
    selectionBackground: colors.selection,
    cursor: colors.cursor,
    // Find's marks stand beside the scroll bar with no line around them.
    overviewRulerBorder: "#00000000",
    ...terminalAnsiColors(colors),
  };
}

export function terminalThemeCssVars(colors: TerminalThemeColors): Record<string, string> {
  const light = colors.appearance === "light";
  const muted = mutedShare(colors.fg, colors.bg);
  const ansi = Object.values(terminalAnsiColors(colors)).map((color, i) => [`--terminal-ansi-${i}`, color]);
  return {
    ...Object.fromEntries(ansi),
    "--terminal-bg": colors.bg,
    "--terminal-fg": colors.fg,
    "--terminal-faint": `color-mix(in srgb, ${colors.fg} ${faintShare(colors.fg, colors.bg)}%, ${colors.bg})`,
    "--terminal-muted-share": `${muted}%`,
    "--terminal-secondary-share": `${(muted + 100) / 2}%`,
    "--terminal-selection": colors.selection,
    "--terminal-cursor": colors.cursor,
    "--terminal-header": colors.header,
    "--terminal-header-text": colors.headerText,
    "--terminal-header-hover": colors.headerHover,
    "--terminal-header-active": colors.headerActive,
    "--terminal-header-border": `color-mix(in srgb, ${colors.fg} 32%, transparent)`,
    "--terminal-tab-active": colors.tabActive,
    // The active tab pill and its hairline come from the theme itself, not the
    // app: a raised chip of the theme's own colors whichever app theme is on.
    "--terminal-tab-active-bg": light
      ? `color-mix(in srgb, #ffffff 75%, ${colors.bg})`
      : `color-mix(in srgb, ${colors.fg} 15%, ${colors.bg})`,
    "--terminal-tab-shadow": light
      ? "inset 0 0 0 1px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.06)"
      : "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
  };
}
