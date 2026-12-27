import YAML, { type YAMLMap } from "yaml";
import { envSecret } from "./envSecret";
import { yamlText } from "./yamlText";

const SHARED = new Set(["services", "actions", "terminals", "profiles"]);

export interface LeftOut {
  // The service or action they belong to.
  owner: string;
  names: string[];
}

export interface SharedSetup {
  yaml: string;
  leftOut: LeftOut[];
}

const nameOf = (key: unknown) => (YAML.isScalar(key) ? String(key.value) : String(key));

// A value that only says where a secret is kept can go into the repo.
function isPlainValue(value: unknown): boolean {
  const held = YAML.isScalar(value) ? value.value : value;
  return typeof held !== "string" || envSecret(held) === null;
}

function dropValues(entry: unknown, owner: string, leftOut: LeftOut[]) {
  if (!YAML.isMap(entry)) return;
  const env = entry.get("env", true);
  if (YAML.isMap(env)) {
    const plain = env.items.filter((pair) => isPlainValue(pair.value));
    if (plain.length > 0) leftOut.push({ owner, names: plain.map((pair) => nameOf(pair.key)) });
    env.items = env.items.filter((pair) => !plain.includes(pair));
    // Notes on what was there may repeat it.
    env.commentBefore = null;
    env.comment = null;
    if (env.items.length === 0) entry.delete("env");
  } else if (env) {
    entry.delete("env");
  }
  const options = entry.get("actions", true);
  if (YAML.isMap(options)) dropEach(options, leftOut, `${owner} › `);
}

function dropEach(entries: YAMLMap, leftOut: LeftOut[], under = "") {
  for (const pair of entries.items) dropValues(pair.value, under + nameOf(pair.key), leftOut);
  entries.items = entries.items.filter((pair) => !YAML.isMap(pair.value) || pair.value.items.length > 0);
}

/** The part of someone's own config to put into the project's shared file: its
 *  services, actions and profiles, without the values of their variables. Null
 *  when there is none of it, or the config can't be read. */
export function sharedSetup(own: string): SharedSetup | null {
  let doc = YAML.parseDocument(own, { merge: true });
  if (doc.errors.length > 0 || !YAML.isMap(doc.contents)) return null;
  let leans = false;
  YAML.visit(doc, { Alias: () => void (leans = true) });
  // An anchor may stand in a part that stays behind.
  if (leans) doc = YAML.parseDocument(YAML.stringify(doc.toJS(), { aliasDuplicateObjects: false, lineWidth: 0 }));
  const top = doc.contents as YAMLMap;
  top.items = top.items.filter(
    (pair) => SHARED.has(nameOf(pair.key)) && YAML.isMap(pair.value) && pair.value.items.length > 0,
  );
  if (top.items.length === 0) return null;
  doc.commentBefore = null;
  top.commentBefore = null;
  const leftOut: LeftOut[] = [];
  for (const pair of top.items) {
    if (nameOf(pair.key) !== "profiles") dropEach(pair.value as YAMLMap, leftOut);
  }
  return { yaml: yamlText(doc, own), leftOut };
}
