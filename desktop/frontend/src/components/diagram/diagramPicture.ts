import { tidyDiagram } from "./tidyDiagram";

// A drawn diagram, as a picture.
export interface DiagramPicture {
  src: string;
  width: number;
  height: number;
}

// Mermaid's drawing as a picture: an image runs and loads nothing, and its
// styles stay inside it. An image has to be well-formed XML, which the HTML
// Mermaid hands back may not be.
export function diagramPicture(svg: string): DiagramPicture | null {
  const drawing = new DOMParser().parseFromString(svg, "text/html").querySelector("svg");
  const [, , width, height] = (drawing?.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  if (!drawing || !(width > 0) || !(height > 0)) return null;
  tidyDiagram(drawing);
  drawing.removeAttribute("style");
  drawing.setAttribute("width", String(width));
  drawing.setAttribute("height", String(height));
  const xml = new XMLSerializer().serializeToString(drawing);
  return { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`, width, height };
}
