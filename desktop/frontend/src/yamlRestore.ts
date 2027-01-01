import YAML from "yaml";

type Doc = ReturnType<typeof YAML.parseDocument>;

const keyOf = (pair: YAML.Pair) => String(YAML.isScalar(pair.key) ? pair.key.value : pair.key);
const nameOf = (item: unknown) => String(YAML.isScalar(item) ? item.value : item);

// Where an item belongs in a list changed since: after the nearest one that was
// before it and is still there.
function placeAfter(names: string[], before: string[], index: number): number {
  for (let i = index - 1; i >= 0; i--) {
    const at = names.indexOf(before[i]);
    if (at >= 0) return at + 1;
  }
  return 0;
}

/** Copies `key` from an earlier version of a map back into the place it had. An
 *  entry added under that name since is kept. */
export function restorePair(map: YAML.YAMLMap, before: YAML.YAMLMap, key: string): void {
  const index = before.items.findIndex((pair) => keyOf(pair) === key);
  if (index < 0 || map.has(key)) return;
  const at = placeAfter(map.items.map(keyOf), before.items.map(keyOf), index);
  map.items.splice(at, 0, before.items[index]);
}

/** Copies `section`'s entry `key` back from an earlier version of the file. */
export function restoreEntry(doc: Doc, before: Doc, section: string, key: string): void {
  const from = before.get(section, true);
  if (!YAML.isMap(from)) return;
  if (!from.has(key)) return;
  let to = doc.get(section, true);
  if (!YAML.isMap(to)) {
    to = doc.createNode({});
    doc.set(section, to);
  }
  restorePair(to as YAML.YAMLMap, from, key);
}

/** Copies `name` back into a list that had it. */
export function restoreListed(list: unknown, before: unknown, name: string): void {
  if (!YAML.isSeq(list) || !YAML.isSeq(before)) return;
  const had = before.items.map(nameOf);
  const names = list.items.map(nameOf);
  const index = had.indexOf(name);
  if (index < 0 || names.includes(name)) return;
  list.items.splice(placeAfter(names, had, index), 0, before.items[index]);
}
