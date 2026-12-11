// Lines of details as a project row and a board card lay them out: up to four,
// each with a left and a right side, and a detail in one place only.
export interface LayoutLine<D extends string> {
  left: D[];
  right: D[];
}

export const MAX_LINES = 4;

export const copyLines = <D extends string>(lines: readonly LayoutLine<D>[]): LayoutLine<D>[] =>
  lines.map((l) => ({ left: [...l.left], right: [...l.right] }));

export function placedDetails<D extends string>(lines: readonly LayoutLine<D>[]): Set<D> {
  return new Set(lines.flatMap((l) => [...l.left, ...l.right]));
}

/** Saved lines as far as they make sense: known details, each the first time
 *  it appears and not in `seen`, and one line at least. Null when there are
 *  no saved lines at all. */
export function readLines<D extends string>(
  raw: unknown,
  isDetail: (v: unknown) => v is D,
  seen: Set<D> = new Set(),
): LayoutLine<D>[] | null {
  if (!Array.isArray(raw)) return null;
  const side = (v: unknown): D[] => {
    if (!Array.isArray(v)) return [];
    const out: D[] = [];
    for (const d of v) {
      if (!isDetail(d) || seen.has(d)) continue;
      seen.add(d);
      out.push(d);
    }
    return out;
  };
  const lines = raw.slice(0, MAX_LINES).map((l) => {
    const line = (l && typeof l === "object" ? l : {}) as Partial<Record<"left" | "right", unknown>>;
    return { left: side(line.left), right: side(line.right) };
  });
  if (lines.length === 0) lines.push({ left: [], right: [] });
  return lines;
}

export function addLine<D extends string>(lines: readonly LayoutLine<D>[]): LayoutLine<D>[] {
  if (lines.length >= MAX_LINES) return copyLines(lines);
  return [...copyLines(lines), { left: [], right: [] }];
}

/** What one row or card draws: each side with only the details that have
 *  something to say, and a line only while one does, or always the first when
 *  it holds the name. */
export function visibleLines<D extends string>(
  lines: readonly LayoutLine<D>[],
  has: (detail: D) => boolean,
  keepFirst: boolean,
): LayoutLine<D>[] {
  const out: LayoutLine<D>[] = [];
  lines.forEach((line, i) => {
    const left = line.left.filter(has);
    const right = line.right.filter(has);
    if ((keepFirst && i === 0) || left.length > 0 || right.length > 0) out.push({ left, right });
  });
  return out;
}
