import { canonicalShortcut, parseShortcut, type HeldCombos } from "./shortcutParse";
import { workStatusKey, workStatusKeyLabel } from "./workStatus";

/** A status's own keys, by its status key (`done`, `custom:Review`…), each a
 *  canonical shortcut. Kept in `statuses.json` beside the palette. */
export type WorkStatusShortcuts = Record<string, string>;

export function normalizeWorkStatusShortcuts(raw: unknown): WorkStatusShortcuts {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: WorkStatusShortcuts = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const parsed = typeof value === "string" && key ? parseShortcut(value) : null;
    if (parsed) out[key] = canonicalShortcut(parsed);
  }
  return out;
}

/** `null` takes the status's keys away. */
export function setWorkStatusShortcut(
  map: WorkStatusShortcuts,
  key: string,
  combo: string | null,
): WorkStatusShortcuts {
  const { [key]: _old, ...rest } = map;
  return combo ? { ...rest, [key]: combo } : rest;
}

const customKey = (label: string) => workStatusKey({ state: "custom", label });

/** The map after one of the user's statuses is renamed, or `undefined` when
 *  that status had no keys. */
export function renameWorkStatusShortcut(
  map: WorkStatusShortcuts,
  oldLabel: string,
  newLabel: string,
): WorkStatusShortcuts | undefined {
  const combo = map[customKey(oldLabel)];
  const label = newLabel.trim();
  if (!combo || !label) return undefined;
  return setWorkStatusShortcut(setWorkStatusShortcut(map, customKey(oldLabel), null), customKey(label), combo);
}

/** The map after one of the user's statuses is removed, or `undefined` when
 *  that status had no keys. */
export function removeWorkStatusShortcut(
  map: WorkStatusShortcuts,
  label: string,
): WorkStatusShortcuts | undefined {
  return map[customKey(label)] ? setWorkStatusShortcut(map, customKey(label), null) : undefined;
}

/** Every combo a status holds, with that status's name; `exceptKey` frees the
 *  status being recorded. */
export function workStatusShortcutCombos(
  map: WorkStatusShortcuts | undefined,
  exceptKey?: string,
): HeldCombos {
  return new Map(
    Object.entries(map ?? {})
      .filter(([key]) => key !== exceptKey)
      .map(([key, combo]) => [combo, `${workStatusKeyLabel(key)} status`]),
  );
}

/** `combos` plus every status's, for a recorder that must keep off both. */
export function withWorkStatusShortcuts(
  combos: HeldCombos,
  map: WorkStatusShortcuts | undefined,
  exceptKey?: string,
): HeldCombos {
  return new Map([...combos, ...workStatusShortcutCombos(map, exceptKey)]);
}
