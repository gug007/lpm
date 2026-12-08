// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { brightness, mix } from "./diagramColors";
import { tidyDiagram } from "./tidyDiagram";

vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
  const pen = { value: "", set fillStyle(color: string) { pen.value = color === "pink" ? "#ffc0cb" : color; }, get fillStyle() { return pen.value; } };
  return pen as never;
});

const draw = (inner: string) => {
  const host = document.createElement("div");
  host.innerHTML = `<svg>${inner}</svg>`;
  tidyDiagram(host);
  return host;
};
const node = (fill: string, text = "") =>
  `<g class="node"><rect style="${fill}"></rect><g class="label" style=""><text style="${text}"><tspan>Hi</tspan></text></g></g>`;
const ink = (host: Element) => host.querySelector("tspan")!.getAttribute("style");

describe("colours", () => {
  it("mix, and say how bright they are", () => {
    expect(mix("#ffffff", "#000000", 0.5)).toBe("#808080");
    expect(brightness("#ffffff")).toBe(1);
    expect(brightness("#000000")).toBe(0);
  });
});

describe("a diagram's boxes", () => {
  it("are written on in what reads on a fill of their own", () => {
    expect(ink(draw(node("fill:#fdd2d2 !important;stroke:#c33")))).toContain("#1a1a1a");
    expect(ink(draw(node("fill:pink")))).toContain("#1a1a1a");
    expect(ink(draw(node("fill:#004422 !important")))).toContain("#ffffff");
  });

  it("keep the theme's text without one, and their own where they set it", () => {
    expect(ink(draw(node("")))).toBeNull();
    expect(ink(draw(node("fill:#fdd2d2", "fill:#900 !important")))).toBeNull();
  });

  it("have a state's name in their middle", () => {
    const host = draw(
      '<g class="node statediagram-state"><rect class="basic label-container"></rect><g class="label" transform="translate(-60, -8.5)"><text>Idle</text></g></g>',
    );
    expect(host.querySelector(".label")!.getAttribute("transform")).toBe("translate(0, -8.5)");
    expect(host.querySelector("text")!.getAttribute("text-anchor")).toBe("middle");
  });
});
