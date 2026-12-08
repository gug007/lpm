import { Kept } from "../../conversation/kept";
import type { DiagramColors } from "./diagramColors";
import { diagramPicture, type DiagramPicture } from "./diagramPicture";
import { diagramTheme } from "./diagramTheme";

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Ubuntu, sans-serif';

// Null is code that's no diagram.
const drawn = new Kept<DiagramPicture | null>(60);
let last: Promise<unknown> = Promise.resolve();
let count = 0;

const keyOf = (code: string, { bg, fg, accent }: DiagramColors) => `${bg} ${fg} ${accent}\n${code}`;

// The diagram `code` draws, if it has been drawn: null when it can't be, and
// undefined before anyone has tried.
export function drawnDiagram(code: string, colors: DiagramColors): DiagramPicture | null | undefined {
  const key = keyOf(code, colors);
  const picture = drawn.get(key);
  // Set again, it counts as the newest.
  if (picture) drawn.set(key, picture);
  return picture;
}

// Draws one diagram at a time: Mermaid's colours are set for all of it at once.
// One nobody wants any more by its turn (`unwanted`) isn't drawn.
export function drawDiagram(
  code: string,
  colors: DiagramColors,
  unwanted?: AbortSignal,
): Promise<DiagramPicture | null | undefined> {
  const picture = last.then(async () => {
    const known = drawnDiagram(code, colors);
    if (known !== undefined || unwanted?.aborted) return known;
    const made = await draw(code, colors).catch(() => null);
    drawn.set(keyOf(code, colors), made);
    return made;
  });
  last = picture;
  return picture;
}

async function draw(code: string, colors: DiagramColors): Promise<DiagramPicture | null> {
  const { default: mermaid } = await import("mermaid");
  const theme = diagramTheme(colors);
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    // Labels that are HTML don't show in an image everywhere.
    htmlLabels: false,
    // Mermaid's own default, ELK, is a megabyte and a half more to load.
    layout: "dagre",
    look: "classic",
    flowchart: { subGraphTitleMargin: { top: 4, bottom: 12 } },
    gantt: { axisFormat: "%b %e", fontSize: 12, sectionFontSize: 12 },
    theme: "base",
    themeVariables: { ...theme, fontFamily: FONT, fontSize: "14px" },
    // Lines Mermaid leaves the page's own colour, which an image doesn't have.
    themeCSS: `.grid .tick line { stroke: ${theme.gridColor}; }`,
    fontFamily: FONT,
  });
  const bench = document.createElement("div");
  bench.setAttribute("aria-hidden", "true");
  bench.style.cssText = "position:fixed;top:0;left:-10000px;width:800px;visibility:hidden;pointer-events:none";
  document.body.append(bench);
  try {
    const { svg } = await mermaid.render(`lpm-diagram-${++count}`, code, bench);
    return diagramPicture(svg);
  } finally {
    bench.remove();
  }
}
