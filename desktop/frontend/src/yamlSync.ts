import YAML from "yaml";
import { yamlText } from "./yamlText";

type Doc = ReturnType<typeof YAML.parseDocument>;

/** What the rows of the map at `path` are called now, by the name each has in
 *  the file. A row that isn't here is gone. */
export interface RowNames {
  path: string[];
  names: Map<string, string>;
}

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => same(v, b[i]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
  }
  return Object.is(a, b);
}

const nameOf = (key: unknown) => String(YAML.isScalar(key) ? key.value : key);

const entryOf = (map: YAML.YAMLMap, name: string) => map.items.find((p) => nameOf(p.key) === name);

const valueOf = (doc: Doc, node: unknown) => (YAML.isNode(node) ? node.toJS(doc) : node);

function holdsAnchor(node: unknown): boolean {
  let found = false;
  if (YAML.isNode(node)) {
    YAML.visit(node, {
      Value: (_, { anchor }) => {
        found ||= !!anchor;
        return found ? YAML.visit.BREAK : undefined;
      },
    });
  }
  return found;
}

function replaced(doc: Doc, node: unknown, value: unknown): YAML.Node {
  const fresh = doc.createNode(value) as YAML.Node;
  if (!YAML.isNode(node)) return fresh;
  fresh.spaceBefore = node.spaceBefore;
  fresh.commentBefore = node.commentBefore;
  if (!YAML.isScalar(fresh)) {
    fresh.commentBefore ??= node.comment;
    return fresh;
  }
  fresh.comment = node.comment;
  if (YAML.isScalar(node)) {
    fresh.anchor = node.anchor;
    const oneLine = typeof value === "string" && !value.includes("\n");
    if (typeof node.value === "string" && !(oneLine && node.type?.startsWith("BLOCK"))) fresh.type = node.type;
  }
  return fresh;
}

function synced(doc: Doc, node: unknown, value: unknown): unknown {
  if (same(valueOf(doc, node), value)) return node;
  if (YAML.isMap(node) && isPlainObject(value)) {
    syncMap(doc, node, value);
    return node;
  }
  if (YAML.isSeq(node) && Array.isArray(value)) {
    const left = [...node.items];
    node.items = value.map((v) => {
      const at = left.findIndex((item) => same(valueOf(doc, item), v));
      return at < 0 ? doc.createNode(v) : left.splice(at, 1)[0];
    });
    return node;
  }
  return replaced(doc, node, value);
}

function syncMap(doc: Doc, map: YAML.YAMLMap, value: Record<string, unknown>) {
  map.items = map.items.filter((pair) => Object.hasOwn(value, nameOf(pair.key)));
  if (map.items.length === 0) map.flow = false;
  for (const [key, v] of Object.entries(value)) {
    const pair = entryOf(map, key);
    if (pair) pair.value = synced(doc, pair.value, v);
    else map.items.push(doc.createPair(key, v));
  }
}

function renameRows(doc: Doc, { path, names }: RowNames) {
  const rows = doc.getIn(path, true);
  if (!YAML.isMap(rows)) return;
  rows.items = rows.items.filter((pair) => names.has(nameOf(pair.key)));
  for (const pair of rows.items) {
    const name = names.get(nameOf(pair.key));
    if (name !== nameOf(pair.key)) pair.key = replaced(doc, pair.key, name);
  }
}

/** Renames an entry of `map` where it stands, with its comments. Returns whether
 *  there was one. */
export function renameEntry(doc: Doc, map: YAML.YAMLMap, from: string, to: string): boolean {
  const pair = entryOf(map, from);
  if (!pair) return false;
  map.items = map.items.filter((p) => p === pair || nameOf(p.key) !== to);
  pair.key = replaced(doc, pair.key, to);
  return true;
}

/** Sets an entry of `map`: what already says the same is left as it's written,
 *  with its comments. */
export function setEntry(doc: Doc, map: YAML.YAMLMap, key: string, value: unknown) {
  const pair = entryOf(map, key);
  if (!pair) {
    map.items.push(doc.createPair(key, value));
  } else if (!same(valueOf(doc, pair.value), value)) {
    // Changed in place, a list or map under an anchor would change wherever
    // else the file uses it.
    const change = holdsAnchor(pair.value) ? replaced : synced;
    pair.value = change(doc, pair.value, value);
  }
}

/** `source` changed to hold `value`: what already says the same is left as it's
 *  written, with its comments and its place in the file. */
export function syncYaml(source: string, value: Record<string, unknown>, renames: RowNames[]): string {
  try {
    const doc = YAML.parseDocument(source);
    if (doc.errors.length === 0 && YAML.isMap(doc.contents)) {
      for (const rename of renames) renameRows(doc, rename);
      syncMap(doc, doc.contents, value);
      const text = yamlText(doc, source);
      if (same(YAML.parse(text), value)) return text;
    }
  } catch {
    // An alias can lose its anchor to an edit: the file is written plainly then.
  }
  return YAML.stringify(value, { lineWidth: 0 });
}
