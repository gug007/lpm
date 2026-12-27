// The terminal input's tools. Each one lives either in the button row under
// the field, as a button of its own, or inside its More menu, and the user
// moves it between the two from either place.

// Canonical order, used by both places, so moving a tool out and back leaves
// the row exactly as it was. Model is listed last because it keeps its seat at
// the right edge beside Send whenever it is in the row; the mic sits there too,
// just before Send.
export const COMPOSER_TOOL_IDS = [
  "mic",
  "actions",
  "newInput",
  "attach",
  "drafts",
  "history",
  "memory",
  "fork",
  "video",
  "image",
  "forkCopy",
  "saveCommand",
  "model",
] as const;

export type ComposerToolId = (typeof COMPOSER_TOOL_IDS)[number];

export const COMPOSER_TOOL_LABEL: Record<ComposerToolId, string> = {
  mic: "Dictate",
  actions: "Refine with AI",
  newInput: "New prompt",
  attach: "Attach files",
  drafts: "Drafts",
  history: "Recent messages",
  memory: "Memory",
  fork: "Fork session",
  forkCopy: "Fork into copy",
  saveCommand: "Save as skill",
  video: "Answer as a video",
  image: "Generate image",
  model: "Model",
};

// Forking into a copy, saving a prompt as a skill and asking for an image are
// once-in-a-while moves, so they start in the menu; everything else is reached
// often enough that a menu hop would be a tax.
export const DEFAULT_COMPOSER_TOOLBAR: readonly ComposerToolId[] = [
  "mic",
  "actions",
  "newInput",
  "attach",
  "drafts",
  "history",
  "memory",
  "fork",
  "video",
  "model",
];

// The tools there were before lpm kept count of which ones a saved layout had
// seen. A layout saved then knows only these, so any tool added since takes
// its default seat rather than landing in the menu unseen.
const COMPOSER_TOOLS_BEFORE_COUNT: readonly ComposerToolId[] = [
  "mic",
  "actions",
  "newInput",
  "drafts",
  "history",
  "memory",
  "fork",
  "forkCopy",
  "saveCommand",
  "model",
];

/** A saved row with every tool added since it was saved put in its default
 *  seat: in the row when the default has it there, in the menu otherwise.
 *  `known` is what the layout had seen; absent for one saved before it was
 *  recorded. */
export function withNewComposerTools(
  row: readonly ComposerToolId[],
  known: readonly ComposerToolId[] | undefined,
): ComposerToolId[] {
  const seen = known ?? COMPOSER_TOOLS_BEFORE_COUNT;
  return COMPOSER_TOOL_IDS.filter(
    (id) => row.includes(id) || (!seen.includes(id) && DEFAULT_COMPOSER_TOOLBAR.includes(id)),
  );
}

export type ComposerToolVariant = "button" | "row";

// How a tool presents itself: its own button in the row, or a row in the More
// menu. A tool with a panel of its own reports the panel opening and closing
// so the menu can stay put behind it and fold away once it is done.
export interface ComposerToolPresentation {
  variant?: ComposerToolVariant;
  onOpenChange?: (open: boolean) => void;
}

/** Sanitize a stored list: known ids only, deduped, in canonical order.
 *  `undefined` for anything that isn't a list, so an emptied row stays
 *  distinct from one that was never touched. */
export function normalizeComposerToolbar(raw: unknown): ComposerToolId[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return COMPOSER_TOOL_IDS.filter((id) => raw.includes(id));
}

/** The list with `id` moved into the button row or back into the menu. */
export function withComposerToolbar(
  current: readonly ComposerToolId[],
  id: ComposerToolId,
  inToolbar: boolean,
): ComposerToolId[] {
  return COMPOSER_TOOL_IDS.filter((item) => (item === id ? inToolbar : current.includes(item)));
}

/** The tools the menu is left holding, in canonical order. */
export function composerMenuTools(inToolbar: readonly ComposerToolId[]): ComposerToolId[] {
  return COMPOSER_TOOL_IDS.filter((id) => !inToolbar.includes(id));
}

export function isDefaultComposerToolbar(current: readonly ComposerToolId[]): boolean {
  return (
    current.length === DEFAULT_COMPOSER_TOOLBAR.length &&
    DEFAULT_COMPOSER_TOOLBAR.every((id, i) => current[i] === id)
  );
}

/** The buttons a row with room for `slots` shows, `keep` always among them, and
 *  those crowded out into its More menu, which is in the row when `more` or when
 *  it holds them. */
export function fitComposerTools(
  tools: readonly ComposerToolId[],
  { slots, more, keep }: { slots: number; more: boolean; keep: ComposerToolId | null },
): { row: ComposerToolId[]; crowdedOut: ComposerToolId[] } {
  if (tools.length + (more ? 1 : 0) <= slots) return { row: [...tools], crowdedOut: [] };
  const kept = tools.filter((id) => id === keep);
  const others = tools.filter((id) => id !== keep).slice(0, Math.max(0, slots - 1 - kept.length));
  const row = tools.filter((id) => kept.includes(id) || others.includes(id));
  return { row, crowdedOut: tools.filter((id) => !row.includes(id)) };
}
