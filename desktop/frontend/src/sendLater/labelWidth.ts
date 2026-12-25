let context: CanvasRenderingContext2D | null | undefined;
const known = new Map<string, number>();

// How wide a strip label draws in `font`. Its digits are all as wide as a zero,
// which a canvas can't be asked for.
export function labelWidth(text: string, font: string): number {
  const digits = text.replace(/\d/g, "0");
  const key = `${font}\n${digits}`;
  const before = known.get(key);
  if (before !== undefined) return before;
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) return digits.length * 6;
  context.font = font;
  const width = Math.ceil(context.measureText(digits).width);
  if (known.size > 500) known.clear();
  known.set(key, width);
  return width;
}
