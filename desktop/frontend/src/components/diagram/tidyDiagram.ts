import { brightness } from "./diagramColors";

const FILL = /(?:^|;)\s*fill:\s*([^;!]+)/;
const DARK = "#1a1a1a";
const LIGHT = "#ffffff";

let pen: CanvasRenderingContext2D | null = null;

// A CSS colour as #rrggbb, when it's one that's opaque.
function opaque(color: string): string | null {
  pen ??= document.createElement("canvas").getContext("2d");
  if (!pen) return null;
  // What a colour it can't read leaves it at.
  pen.fillStyle = "#000000";
  pen.fillStyle = color;
  return pen.fillStyle.startsWith("#") ? pen.fillStyle : null;
}

const colored = (element: Element) => /fill|color/.test(element.getAttribute("style") ?? "");

// A box the agent gave a fill of its own is written on in black or white,
// whichever reads: the theme's text is only sure to on the theme's boxes.
function contrast(drawing: Element) {
  for (const box of drawing.querySelectorAll(".node, .cluster")) {
    const shape = [...box.querySelectorAll("[style]")].find(
      (element) => !element.closest(".label, .cluster-label") && FILL.test(element.getAttribute("style")!),
    );
    const fill = shape && opaque(FILL.exec(shape.getAttribute("style")!)![1].trim());
    if (!fill) continue;
    const ink = brightness(fill) > 0.55 ? DARK : LIGHT;
    for (const text of box.querySelectorAll("text")) {
      const label = text.closest(".label, .cluster-label");
      if (colored(text) || (label && colored(label))) continue;
      for (const part of [text, ...text.querySelectorAll("tspan")]) {
        part.setAttribute("style", `fill:${ink} !important`);
      }
    }
  }
}

// Mermaid starts a state's name at its box's left edge.
function centerStates(drawing: Element) {
  for (const label of drawing.querySelectorAll(".statediagram-state > rect.label-container + .label")) {
    const y = /translate\([^,]+,\s*([-\d.]+)\)/.exec(label.getAttribute("transform") ?? "")?.[1];
    if (y === undefined) continue;
    label.setAttribute("transform", `translate(0, ${y})`);
    label.querySelector("text")?.setAttribute("text-anchor", "middle");
  }
}

// Words drawn both as HTML and as text are text: an image may not show HTML.
function plainWords(drawing: Element) {
  for (const html of drawing.querySelectorAll("switch > foreignObject")) html.remove();
}

// What Mermaid's drawing gets wrong, put right.
export function tidyDiagram(drawing: Element) {
  plainWords(drawing);
  contrast(drawing);
  centerStates(drawing);
}
