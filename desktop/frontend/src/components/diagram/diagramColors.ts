// The colours a diagram is drawn in, each as #rrggbb.
export interface DiagramColors {
  bg: string;
  fg: string;
  accent: string;
}

const HEX = /^#([\da-f]{6}|[\da-f]{3})$/i;

function hex(value: string, otherwise: string): string {
  const color = value.trim();
  if (!HEX.test(color)) return otherwise;
  return color.length === 4 ? color.replace(/[\da-f]/gi, "$&$&") : color;
}

// Where `element` is: the app's own, or in a chat its terminal theme's.
export function readDiagramColors(element: Element): DiagramColors {
  const style = getComputedStyle(element);
  return {
    bg: hex(style.getPropertyValue("--bg-primary"), "#ffffff"),
    fg: hex(style.getPropertyValue("--text-primary"), "#1a1a1a"),
    accent: hex(style.getPropertyValue("--accent-blue"), "#3b82f6"),
  };
}

const channels = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));

// `part` of `color` over the rest of `base`.
export function mix(color: string, base: string, part: number): string {
  const under = channels(base);
  const mixed = channels(color).map((value, i) => Math.round(value * part + under[i] * (1 - part)));
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

// How bright a colour looks, from 0 to 1.
export function brightness(color: string): number {
  const [r, g, b] = channels(color);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
