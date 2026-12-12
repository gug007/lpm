// What each Files tab has open and its unsaved drafts, held outside the
// component: splitting a pane or moving the tab remounts it, and a closed tab
// can still be brought back while its undo toast is up.
export interface DirtyBuffer {
  baseline: string;
  draft: string;
}

export interface HeldFiles {
  path: string | null;
  buffers: ReadonlyMap<string, DirtyBuffer>;
}

// The tab's All changes stack: whether it shows, where it reads, and its unsaved
// edits. While the stack is up its buffers are its editor models, so only which
// files are dirty is kept current; their text is taken as the stack unmounts.
export interface HeldStack {
  shown: boolean;
  anchor: { path: string; offset: number } | null;
  dirty: ReadonlySet<string>;
  drafts: ReadonlyMap<string, DirtyBuffer>;
}

const held = new Map<string, HeldFiles>();
const stacks = new Map<string, HeldStack>();
const NO_STACK: HeldStack = { shown: false, anchor: null, dirty: new Set(), drafts: new Map() };

export function heldFiles(tabId: string): HeldFiles | undefined {
  return held.get(tabId);
}

export function holdFiles(tabId: string, files: HeldFiles): void {
  if (files.path === null && files.buffers.size === 0) held.delete(tabId);
  else held.set(tabId, files);
}

export function heldStack(tabId: string): HeldStack {
  return stacks.get(tabId) ?? NO_STACK;
}

export function holdStack(tabId: string, change: Partial<HeldStack>): void {
  const next = { ...heldStack(tabId), ...change };
  if (!next.shown && !next.anchor && next.dirty.size === 0 && next.drafts.size === 0) {
    stacks.delete(tabId);
  } else {
    stacks.set(tabId, next);
  }
}

export function forgetFiles(tabId: string): void {
  held.delete(tabId);
  stacks.delete(tabId);
}

export function hasUnsavedFiles(tabId: string): boolean {
  const stack = heldStack(tabId);
  return (held.get(tabId)?.buffers.size ?? 0) > 0 || stack.dirty.size > 0 || stack.drafts.size > 0;
}
