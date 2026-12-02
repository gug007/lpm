// The Usage button's face for `labelSvg`: computers seen today, then the new
// installs among them. 16 tall, so the button keeps the footer row's height.

const DIGIT = 6.6;
const BOLD_DIGIT = 7;
const TEXT = "font-size:11px;font-variant-numeric:tabular-nums";

export function buttonSvg({ n, installs }) {
  const count = String(n);
  const added = installs ? `+${installs} new` : "0 new";
  const dot = 10 + count.length * BOLD_DIGIT + 6;
  const after = dot + 5.5;
  const width = Math.ceil(after + (added.length - 4) * DIGIT + 23 + 10);
  const tone = installs ? "fill:var(--lpm-green)" : "fill:var(--lpm-muted)";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="16" viewBox="0 0 ${width} 16">`,
    `<text x="10" y="12" style="fill:var(--lpm-text);fill-opacity:.9;font-weight:600;${TEXT}">${count}</text>`,
    `<circle cx="${dot}" cy="8.5" r="1" style="fill:var(--lpm-muted)"/>`,
    `<text x="${after}" y="12" style="${tone};font-weight:500;${TEXT}">${added}</text>`,
    "</svg>",
  ].join("");
}
