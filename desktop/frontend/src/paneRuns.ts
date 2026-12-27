import type { PaneNode, PaneSplit, SplitDirection } from "./paneTree";

// A run is what stands side by side in one row or one column: a split and every
// split of the same direction nested in it. Its cells share the space evenly
// until a divider is dragged, however deep the tree nests them.

const EPSILON = 0.001;

const continues = (node: PaneNode, direction: SplitDirection): node is PaneSplit =>
  node.kind === "split" && node.direction === direction;

/** How many cells of a `direction` run `node` takes up. */
export function runCells(node: PaneNode, direction: SplitDirection): number {
  return continues(node, direction) ? runCells(node.a, direction) + runCells(node.b, direction) : 1;
}

function evenRun(node: PaneNode, direction: SplitDirection): PaneNode {
  if (!continues(node, direction)) return node;
  const a = evenRun(node.a, direction);
  const b = evenRun(node.b, direction);
  const cells = runCells(a, direction);
  const ratio = cells / (cells + runCells(b, direction));
  return a === node.a && b === node.b && ratio === node.ratio ? node : { ...node, a, b, ratio };
}

function isEven(node: PaneNode, direction: SplitDirection): boolean {
  if (!continues(node, direction)) return true;
  const cells = runCells(node.a, direction);
  const share = cells / (cells + runCells(node.b, direction));
  return Math.abs(node.ratio - share) < EPSILON && isEven(node.a, direction) && isEven(node.b, direction);
}

export function nodeAt(root: PaneNode, path: readonly number[]): PaneNode {
  let node = root;
  for (const side of path) {
    if (node.kind !== "split") return node;
    node = side === 0 ? node.a : node.b;
  }
  return node;
}

export function mapAt(node: PaneNode, path: readonly number[], fn: (n: PaneNode) => PaneNode): PaneNode {
  if (path.length === 0) return fn(node);
  if (node.kind !== "split") return node;
  const [side, ...rest] = path;
  const child = side === 0 ? node.a : node.b;
  const next = mapAt(child, rest, fn);
  if (next === child) return node;
  return side === 0 ? { ...node, a: next } : { ...node, b: next };
}

/** Where the run holding the split at `path` starts. */
function runStart(root: PaneNode, path: readonly number[]): number[] {
  const node = nodeAt(root, path);
  const top = [...path];
  if (node.kind !== "split") return top;
  while (top.length > 0 && continues(nodeAt(root, top.slice(0, -1)), node.direction)) top.pop();
  return top;
}

/** The run of `direction` that the pane at `path` is a cell of, while it is even.
 *  Null when the pane is no cell of one, or a divider was dragged. */
export function evenRunAround(root: PaneNode, path: readonly number[] | null, direction: SplitDirection): number[] | null {
  if (!path || path.length === 0) return null;
  const parent = path.slice(0, -1);
  if (!continues(nodeAt(root, parent), direction)) return null;
  const top = runStart(root, parent);
  return isEven(nodeAt(root, top), direction) ? top : null;
}

/** The tree with the run that starts at `top` shared evenly. */
export const evenRunAt = (root: PaneNode, top: readonly number[], direction: SplitDirection): PaneNode =>
  mapAt(root, top, (node) => evenRun(node, direction));

/** The same for the run holding the split at `path`, dragged or not. */
export function evenOutSplit(root: PaneNode, path: readonly number[]): PaneNode {
  const node = nodeAt(root, path);
  return node.kind === "split" ? evenRunAt(root, runStart(root, path), node.direction) : root;
}

/** Whether nothing was dragged in the `direction` run that the node at `path` is
 *  in, or would start. */
export function isRunEven(root: PaneNode, path: readonly number[], direction: SplitDirection): boolean {
  const at = continues(nodeAt(root, path), direction) || path.length === 0 ? path : path.slice(0, -1);
  return isEven(nodeAt(root, runStart(root, at)), direction);
}
