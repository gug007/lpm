import {
  collectTerminals,
  terminalDisplayLabel,
  type PaneNode,
  type TerminalInstance,
} from "./paneTree";

export function disambiguateLabelAgainst(
  base: string,
  usedLabels: Iterable<string>,
): string {
  const used = new Set(usedLabels);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

// `title` for `tab`, numbered only when another tab already goes by the same
// name with its fork mark. A fork shares its conversation's title, so the mark is
// what sets it apart from the original.
export function uniqueSessionTitle(
  tab: TerminalInstance,
  title: string,
  usedLabels: Iterable<string>,
): string {
  const used = new Set(usedLabels);
  const labelOf = (sessionTitle: string) => terminalDisplayLabel({ ...tab, sessionTitle });
  let candidate = title;
  for (let n = 2; used.has(labelOf(candidate)); n++) candidate = `${title} ${n}`;
  return candidate;
}

// The smallest "Terminal N" not already used, so labels don't collide after
// terminals are closed and re-created in different order.
export function nextTerminalLabel(used: ReadonlySet<string>): string {
  let n = 1;
  while (used.has(`Terminal ${n}`)) n++;
  return `Terminal ${n}`;
}

export function pickTerminalLabel(node: PaneNode | null): string {
  return nextTerminalLabel(new Set(node ? collectTerminals(node).map(terminalDisplayLabel) : []));
}

// Terminals launched from the same action share the action's label. When one is
// already open, suffix the new tab so the strip never shows two identical names:
// "Ultracode", "Ultracode 2", "Ultracode 3". The first instance keeps the bare
// label; a gap left by a closed tab is refilled (smallest free suffix wins).
export function disambiguateLabel(node: PaneNode | null, base: string): string {
  return disambiguateLabelAgainst(
    base,
    node ? collectTerminals(node).map(terminalDisplayLabel) : [],
  );
}
