// How a site's icon reads against the sidebar. Some are drawn for one background
// only: GitHub's is a black octocat on nothing, made for light browser tabs.

export interface IconTone {
  // A square of its own, whatever it holds: it reads on any background.
  tile: boolean;
  // One gray tone on clear ground: drawn in the text color instead.
  glyph: boolean;
  // How much of it shows against a dark and a light background, 0 to 1.
  onDark: number;
  onLight: number;
}

export type IconLook = "plain" | "tint" | "plate";

// The side the icon is drawn at to be measured, in pixels.
export const TONE_SIDE = 32;

const linear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

// The tone of an icon from its RGBA pixels.
export function iconTone(px: ArrayLike<number>): IconTone {
  let clear = 0;
  let solid = 0;
  let colorful = 0;
  let dark = 0;
  let light = 0;
  let seenOnDark = 0;
  let seenOnLight = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    const a = px[i + 3];
    if (a < 32) clear++;
    if (a < 128) continue;
    solid++;
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) > 48) colorful++;
    const y = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    if (y < 0.2) dark++;
    else if (y > 0.5) light++;
    if (y > 0.07) seenOnDark++;
    if (y < 0.45) seenOnLight++;
  }
  if (solid === 0) return { tile: false, glyph: false, onDark: 1, onLight: 1 };
  return {
    tile: clear / (px.length / 4) < 0.1,
    glyph: colorful / solid < 0.15 && Math.min(dark, light) / solid < 0.08,
    onDark: seenOnDark / solid,
    onLight: seenOnLight / solid,
  };
}

// A glyph takes the text color; an icon that would all but vanish on this
// background sits on a small plate of the text color.
export function iconLook(tone: IconTone | null, dark: boolean): IconLook {
  if (!tone || tone.tile) return "plain";
  if (tone.glyph) return "tint";
  return (dark ? tone.onDark : tone.onLight) < 0.15 ? "plate" : "plain";
}

// Measures an icon in the page; null where there's no canvas to draw it on.
export async function measureIconTone(src: string): Promise<IconTone | null> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = TONE_SIDE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, TONE_SIDE, TONE_SIDE);
    return iconTone(ctx.getImageData(0, 0, TONE_SIDE, TONE_SIDE).data);
  } catch {
    return null;
  }
}
