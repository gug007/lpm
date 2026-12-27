import YAML, { type Document, type Node, type Pair, type YAMLMap } from "yaml";
import { count } from "./count";
import { isPlainObject } from "./yamlSync";
import { yamlText } from "./yamlText";

export type LossKind = "service" | "action" | "terminal" | "variable" | "profile" | "setting";

/** Something of the current config that a generated one doesn't have. */
export interface Loss {
  kind: LossKind;
  name: string;
  // The service, action or terminal a variable belongs to.
  owner?: string;
  path: string[];
}

/** One kind of loss, for the note: "3 variables", of "api", names. */
export interface LossGroup {
  count: string;
  owner?: string;
  names: string;
}

const NOUNS: Record<LossKind, [string, string]> = {
  service: ["service", "services"],
  action: ["action", "actions"],
  terminal: ["terminal", "terminals"],
  variable: ["variable", "variables"],
  profile: ["profile", "profiles"],
  setting: ["other setting", "other settings"],
};
const KINDS = Object.keys(NOUNS) as LossKind[];
const SECTIONS: Record<string, LossKind> = { services: "service", actions: "action", terminals: "terminal", profiles: "profile" };
// Which project it is: a generated config always keeps these.
const IDENTITY = new Set(["name", "root", "ssh"]);
const NAMES_SHOWN = 4;

type Dict = Record<string, unknown>;
const dict = (value: unknown): Dict => (isPlainObject(value) ? value : {});

function entryLosses(kind: LossKind, before: Dict, after: Dict, path: string[], parents: string[]): Loss[] {
  return Object.keys(before).flatMap((key): Loss[] => {
    const at = [...path, key];
    const names = [...parents, key];
    const name = names.join(" › ");
    if (!Object.hasOwn(after, key)) return [{ kind, name, path: at }];
    if (kind === "profile") return [];
    const [mine, theirs] = [dict(before[key]), dict(after[key])];
    const kept = dict(theirs.env);
    return [
      ...Object.keys(dict(mine.env))
        .filter((variable) => !Object.hasOwn(kept, variable))
        .map((variable): Loss => ({ kind: "variable", name: variable, owner: name, path: [...at, "env", variable] })),
      ...entryLosses(kind, dict(mine.actions), dict(theirs.actions), [...at, "actions"], names),
    ];
  });
}

/** What `generated` leaves out of `current`, or null when either isn't YAML. */
export function configLosses(current: string, generated: string): Loss[] | null {
  let before: Dict;
  let after: Dict;
  try {
    before = dict(YAML.parse(current));
    after = dict(YAML.parse(generated));
  } catch {
    return null;
  }
  return Object.keys(before).flatMap((key): Loss[] => {
    if (Object.hasOwn(SECTIONS, key)) return entryLosses(SECTIONS[key], dict(before[key]), dict(after[key]), [key], []);
    if (IDENTITY.has(key) || Object.hasOwn(after, key)) return [];
    return [{ kind: "setting", name: key, path: [key] }];
  });
}

function shortList(names: string[]): string {
  const shown = names.slice(0, NAMES_SHOWN).join(", ");
  return names.length > NAMES_SHOWN ? `${shown} and ${names.length - NAMES_SHOWN} more` : shown;
}

export function groupLosses(losses: readonly Loss[]): LossGroup[] {
  return KINDS.flatMap((kind) => {
    const ofKind = losses.filter((loss) => loss.kind === kind);
    return [...new Set(ofKind.map((loss) => loss.owner))].map((owner) => {
      const names = ofKind.filter((loss) => loss.owner === owner).map((loss) => loss.name);
      return { count: count(names.length, ...NOUNS[kind]), owner, names: shortList(names) };
    });
  });
}

function hasAlias(node: Node): boolean {
  let found = false;
  YAML.visit(node, {
    Alias: () => {
      found = true;
      return YAML.visit.BREAK;
    },
  });
  return found;
}

// A node from `from` that can live in another document: copied with its
// comments, or rebuilt from its value when it leans on an anchor left behind.
function carried(value: unknown, from: Document, into: Document): unknown {
  if (!YAML.isNode(value)) return value;
  return hasAlias(value) ? into.createNode(value.toJS(from)) : value.clone();
}

const keyOf = (pair: Pair) => (YAML.isScalar(pair.key) ? String(pair.key.value) : String(pair.key));
const pairOf = (map: YAMLMap, key: string) => map.items.find((pair) => keyOf(pair) === key);

function mapIn(value: unknown, doc: Document): YAMLMap | null {
  const node = YAML.isAlias(value) ? value.resolve(doc) : value;
  return YAML.isMap(node) ? node : null;
}

// Into `target`, after the nearest one above it that `target` has too.
function insertInPlace(target: YAMLMap, source: YAMLMap, pair: Pair) {
  const above = source.items.slice(0, source.items.findIndex((item) => keyOf(item) === keyOf(pair)));
  const known = new Set(above.map(keyOf));
  target.items.splice(target.items.findLastIndex((item) => known.has(keyOf(item))) + 1, 0, pair);
}

// The map to put something back into. A command written on its own line
// becomes an entry that can hold more.
function opened(value: unknown, doc: Document): YAMLMap {
  const map = mapIn(value, doc);
  if (map && map === value) return map;
  if (map) return doc.createNode(map.toJS(doc)) as YAMLMap;
  const command = YAML.isScalar(value) && value.value !== null && value.value !== "" ? { cmd: value.value } : {};
  return doc.createNode(command) as YAMLMap;
}

function putBack(doc: Document, mine: Document, path: string[]) {
  let source = mapIn(mine.contents, mine);
  doc.contents = opened(doc.contents, doc) as typeof doc.contents;
  let target = doc.contents as unknown as YAMLMap;
  for (const [i, key] of path.entries()) {
    const from = source && pairOf(source, key);
    if (!source || !from) return;
    const there = pairOf(target, key);
    if (i === path.length - 1) {
      if (!there) insertInPlace(target, source, new YAML.Pair(carried(from.key, mine, doc), carried(from.value, mine, doc)));
      return;
    }
    const inner = opened(there?.value, doc);
    if (there) there.value = inner;
    else insertInPlace(target, source, new YAML.Pair(carried(from.key, mine, doc), inner));
    source = mapIn(from.value, mine);
    target = inner;
  }
}

/** The generated config with `losses` put back where they stood in `current`. */
export function withKept(generated: string, current: string, losses: readonly Loss[]): string {
  const doc = YAML.parseDocument(generated);
  const mine = YAML.parseDocument(current);
  for (const { path } of losses) putBack(doc, mine, path);
  return yamlText(doc, generated, current);
}
