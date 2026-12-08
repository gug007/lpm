import { brightness, mix, type DiagramColors } from "./diagramColors";

const RED = "#d6455d";
// What tells slices, branches and sections apart, after the accent.
const HUES = ["#22a06b", "#d98a1c", "#8b6cf0", RED, "#12a3b4", "#c850a8", "#7a8699"];

// Mermaid's own names for its colours, from the few a diagram is drawn in.
export function diagramTheme({ bg, fg, accent }: DiagramColors): Record<string, unknown> {
  const grey = (part: number) => mix(fg, bg, part);
  const box = mix(accent, bg, 0.14);
  const edge = mix(accent, bg, 0.6);
  const hues = [accent, ...HUES];
  const theme: Record<string, unknown> = {
    darkMode: brightness(bg) < 0.5,
    background: bg,
    primaryColor: box,
    primaryBorderColor: edge,
    primaryTextColor: fg,
    secondaryColor: grey(0.1),
    secondaryBorderColor: grey(0.35),
    secondaryTextColor: fg,
    tertiaryColor: grey(0.05),
    tertiaryBorderColor: grey(0.25),
    tertiaryTextColor: fg,
    lineColor: grey(0.6),
    textColor: fg,
    titleColor: fg,
    clusterBkg: grey(0.04),
    clusterBorder: grey(0.2),
    edgeLabelBackground: bg,
    noteBkgColor: grey(0.1),
    noteBorderColor: grey(0.3),
    noteTextColor: fg,
    actorLineColor: grey(0.35),
    signalColor: grey(0.7),
    signalTextColor: fg,
    labelTextColor: fg,
    loopTextColor: fg,
    activationBkgColor: grey(0.16),
    activationBorderColor: grey(0.4),
    sequenceNumberColor: bg,
    dropShadow: "none",
    useGradient: false,
    gridColor: grey(0.18),
    sectionBkgColor: grey(0.04),
    sectionBkgColor2: grey(0.04),
    altSectionBkgColor: bg,
    taskBkgColor: box,
    taskBorderColor: edge,
    taskTextColor: fg,
    taskTextDarkColor: fg,
    taskTextLightColor: fg,
    taskTextOutsideColor: fg,
    activeTaskBkgColor: mix(accent, bg, 0.4),
    activeTaskBorderColor: accent,
    doneTaskBkgColor: grey(0.14),
    doneTaskBorderColor: grey(0.35),
    critBkgColor: mix(RED, bg, 0.35),
    critBorderColor: mix(RED, bg, 0.8),
    todayLineColor: mix(RED, bg, 0.8),
    pieStrokeColor: bg,
    pieOuterStrokeColor: bg,
    pieTitleTextColor: fg,
    pieSectionTextColor: fg,
    pieLegendTextColor: fg,
    pieOpacity: "1",
    xyChart: { plotColorPalette: hues.map((hue) => mix(hue, bg, 0.75)).join(",") },
  };
  for (let i = 0; i < 12; i++) {
    const hue = hues[i % hues.length];
    theme[`pie${i + 1}`] = mix(hue, bg, 0.55);
    theme[`cScale${i}`] = mix(hue, bg, 0.28);
    theme[`cScaleLabel${i}`] = fg;
    if (i < 8) {
      theme[`git${i}`] = mix(hue, bg, 0.75);
      theme[`gitBranchLabel${i}`] = bg;
      theme[`fillType${i}`] = mix(hue, bg, 0.2);
    }
  }
  return theme;
}
