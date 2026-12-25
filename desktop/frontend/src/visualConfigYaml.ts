import YAML from "yaml";
import { inputsMap } from "./inputsMap";
import { readSshPlace, writeSshPlace, type SshPlace } from "./sshPlace";
import { isPlainObject, syncYaml, type RowNames } from "./yamlSync";

export interface ServiceEntry {
  // What profiles call the service while the form is open, whatever its name
  // is being changed to.
  id: string;
  key: string;
  originalKey?: string;
  cmd: string;
  cwd: string;
  port: string;
  env: [string, string][];
}

export interface ActionInputEntry {
  key: string;
  originalKey?: string;
  label: string;
  type: string;
  required: boolean;
  placeholder: string;
  default: string;
  persist: boolean;
}

export interface ActionEntry {
  key: string;
  originalKey?: string;
  cmd: string;
  label: string;
  cwd: string;
  env: [string, string][];
  confirm: boolean;
  display: string;
  type: string;
  inputs: ActionInputEntry[];
}

export interface TerminalEntry {
  key: string;
  originalKey?: string;
  cmd: string;
  label: string;
  cwd: string;
  env: [string, string][];
  display: string;
}

export interface ProfileEntry {
  key: string;
  originalKey?: string;
  // Service ids, or the name of a service that isn't in this file.
  services: string[];
}

export interface ConfigForm {
  name: string;
  root: string;
  parentName: string;
  claudeAccount: string | null;
  // The project's own account list; null when the key is absent. An empty list
  // on a copy means "the main accounts, not the parent's choice".
  claudeAccounts: string[] | null;
  codexAccount: string | null;
  hasSsh: boolean;
  // Where a project on a server lives; null for any other.
  ssh: SshPlace | null;
  services: ServiceEntry[];
  actions: ActionEntry[];
  terminals: TerminalEntry[];
  profiles: ProfileEntry[];
}

export type NameProblem = "missing" | "taken";

/** Why the file can't hold the row at `index`, as it keys rows by name: the
 *  first of a name is the one written. */
export function nameProblem(names: string[], index: number): NameProblem | null {
  if (!names[index]) return "missing";
  return names.indexOf(names[index]) < index ? "taken" : null;
}

function written<T>(rows: T[], nameOf: (row: T) => string): T[] {
  const names = rows.map(nameOf);
  return rows.filter((_, i) => !nameProblem(names, i));
}

const byKey = (row: { key: string }) => row.key;

function str(v: unknown): string {
  return v === undefined || v === null ? "" : String(v);
}

type Doc = ReturnType<typeof YAML.parseDocument>;

// A variable is text to the program that reads it, so an unquoted value is
// taken as it's written: 1.10 is not 1.1.
function envText(doc: Doc, path: string[], v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "object" && v !== null) return JSON.stringify(v);
  const node = doc.getIn(path, true);
  return (v !== null && YAML.isScalar(node) && node.source) || str(v);
}

function parseEntry(
  doc: Doc,
  section: string,
  key: string,
  v: unknown,
): { key: string; originalKey: string; cmd: string; cwd: string; env: [string, string][] } {
  const obj = isPlainObject(v) ? v : {};
  return {
    key,
    originalKey: key,
    cmd: typeof v === "string" ? v : str(obj.cmd),
    cwd: str(obj.cwd),
    env: Object.entries(obj.env || {}).map(([name, value]) => [
      name,
      envText(doc, [section, key, "env", name], value),
    ]),
  };
}

export function parseYaml(yaml: string): ConfigForm {
  const doc = YAML.parseDocument(yaml);
  if (doc.errors.length > 0) throw doc.errors[0];
  const raw = doc.toJS() || {};
  return {
    name: raw.name || "",
    root: raw.root || "",
    parentName: typeof raw.parent_name === "string" ? raw.parent_name : "",
    claudeAccount: typeof raw.claudeAccount === "string" ? raw.claudeAccount : null,
    claudeAccounts: Array.isArray(raw.claudeAccounts)
      ? raw.claudeAccounts.filter((id: unknown): id is string => typeof id === "string")
      : typeof raw.claudeAccounts === "string"
        ? [raw.claudeAccounts]
        : null,
    codexAccount: typeof raw.codexAccount === "string" ? raw.codexAccount : null,
    hasSsh: isPlainObject(raw.ssh),
    ssh: readSshPlace(raw.ssh, raw.root),
    services: Object.entries((raw.services as Record<string, unknown>) || {}).map(([key, v]) => {
      const obj = isPlainObject(v) ? v : {};
      return { ...parseEntry(doc, "services", key, v), id: key, port: obj.port ? String(obj.port) : "" };
    }),
    actions: Object.entries((raw.actions as Record<string, unknown>) || {}).map(([key, v]) => {
      const base = parseEntry(doc, "actions", key, v);
      const obj = isPlainObject(v) ? v : {};
      const rawInputs = inputsMap(obj.inputs);
      return {
        ...base,
        label: str(obj.label),
        confirm: Boolean(obj.confirm),
        display: str(obj.display),
        type: str(obj.type),
        inputs: Object.entries(rawInputs).map(([k, inp]) => {
          const o = (inp as Record<string, unknown>) || {};
          return {
            key: k,
            originalKey: k,
            label: str(o.label),
            type: str(o.type) || "text",
            required: Boolean(o.required),
            placeholder: str(o.placeholder),
            default: str(o.default),
            persist: Boolean(o.persist),
          };
        }),
      };
    }),
    terminals: Object.entries((raw.terminals as Record<string, unknown>) || {}).map(([key, v]) => {
      const obj = isPlainObject(v) ? v : {};
      return { ...parseEntry(doc, "terminals", key, v), label: str(obj.label), display: str(obj.display) };
    }),
    profiles: Object.entries((raw.profiles as Record<string, string[]>) || {}).map(([key, v]) => ({
      key,
      originalKey: key,
      services: Array.isArray(v) ? v.map(str) : [],
    })),
  };
}

/** Where the project in `yaml` lives, when it's on a server and can be read. */
export function sshPlaceIn(yaml: string): SshPlace | null {
  try {
    return parseYaml(yaml).ssh;
  } catch {
    return null;
  }
}

// A port that isn't a number is written as typed, so the save is refused with
// a message naming it instead of the port silently disappearing.
function portValue(port: string): number | string {
  const text = port.trim();
  return /^\d+$/.test(text) ? Number(text) : text;
}

// One the form leaves empty goes; one the file already has empty stays as it is.
function put(obj: Record<string, unknown>, field: string, value: unknown) {
  if (value) obj[field] = value;
  else if (obj[field]) delete obj[field];
}

function mergeEntry(
  original: unknown,
  entry: { originalKey?: string; cmd: string; cwd: string; env: [string, string][] },
  extras: Record<string, unknown>,
): unknown {
  const obj: Record<string, unknown> = isPlainObject(original) ? { ...original } : {};

  // An entry can do without a command: a menu of actions, or the place given
  // to a button another layer defines.
  if (entry.cmd || !entry.originalKey || "cmd" in obj || typeof original === "string") obj.cmd = entry.cmd;
  put(obj, "cwd", entry.cwd);
  const env = written(entry.env, ([k]) => k);
  if (env.length > 0) obj.env = Object.fromEntries(env);
  else delete obj.env;

  for (const [k, v] of Object.entries(extras)) put(obj, k, v);

  const keys = Object.keys(obj);
  if (keys.length === 0) return original;
  const longhand = isPlainObject(original) && Object.keys(original).length === 1;
  if (keys.length === 1 && keys[0] === "cmd" && !longhand) return obj.cmd;
  return obj;
}

function rowNames(path: string[], rows: { key: string; originalKey?: string }[]): RowNames {
  const kept = rows.flatMap(({ key, originalKey }) => (originalKey === undefined ? [] : [[originalKey, key] as const]));
  return { path, names: new Map(kept) };
}

// What the file holds for a row, or nothing for one the form added.
function rowIn(rows: Record<string, unknown>, { originalKey }: { originalKey?: string }): unknown {
  return originalKey === undefined ? undefined : rows[originalKey];
}

// Profiles and dependencies follow a service to its new name, and drop one
// that's gone. A name this file doesn't define is another layer's: it stays.
function followServices(refs: unknown[], services: ServiceEntry[], original: Record<string, unknown>): string[] {
  const names = new Map(services.map((s) => [s.id, s.key]));
  const followed = refs.flatMap((ref) => {
    const id = str(ref);
    return names.get(id) ?? (Object.hasOwn(original, id) ? [] : id);
  });
  return [...new Set(followed)].filter(Boolean);
}

export function serializeToYaml(form: ConfigForm, originalContent: string): string {
  let doc: Record<string, unknown>;
  try {
    const parsed = YAML.parse(originalContent);
    doc = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    doc = {};
  }

  if (form.name) doc.name = form.name;
  else delete doc.name;

  if (form.root) doc.root = form.root;
  else delete doc.root;

  if (form.ssh) doc.ssh = writeSshPlace(doc.ssh, form.ssh);

  // "" is written out on every project: it means the main login only, which
  // an absent key no longer does (that is the main accounts).
  if (form.claudeAccount === null) delete doc.claudeAccount;
  else doc.claudeAccount = form.claudeAccount;
  if (form.claudeAccounts === null) delete doc.claudeAccounts;
  else doc.claudeAccounts = form.claudeAccounts;
  if (form.codexAccount === null) delete doc.codexAccount;
  else doc.codexAccount = form.codexAccount;

  const renames: RowNames[] = [];

  const origSvcs = isPlainObject(doc.services) ? doc.services : {};
  const services = written(form.services, byKey);
  const svcs: Record<string, unknown> = {};
  for (const s of services) {
    const svc = mergeEntry(rowIn(origSvcs, s), s, { port: portValue(s.port) });
    if (isPlainObject(svc)) {
      for (const field of ["dependsOn", "depends_on"]) {
        const refs = svc[field];
        if (Array.isArray(refs)) svc[field] = followServices(refs, services, origSvcs);
      }
    }
    svcs[s.key] = svc;
  }
  renames.push(rowNames(["services"], services));
  if (Object.keys(svcs).length > 0) doc.services = svcs;
  else delete doc.services;

  const origActs = isPlainObject(doc.actions) ? doc.actions : {};
  const actions = written(form.actions, byKey);
  const acts: Record<string, unknown> = {};
  for (const a of actions) {
    const origAct = rowIn(origActs, a);
    const origInputs = isPlainObject(origAct) ? inputsMap(origAct.inputs) : {};
    let inputsObj: Record<string, unknown> | undefined;
    const inputs = written(a.inputs, byKey);
    if (a.originalKey !== undefined) renames.push(rowNames(["actions", a.originalKey, "inputs"], inputs));
    if (inputs.length > 0) {
      inputsObj = {};
      for (const inp of inputs) {
        const origInp = rowIn(origInputs, inp);
        const o: Record<string, unknown> = isPlainObject(origInp) ? { ...origInp } : {};
        put(o, "label", inp.label);
        if (inp.type !== (o.type ?? "text")) put(o, "type", inp.type !== "text" && inp.type);
        put(o, "required", inp.required);
        put(o, "placeholder", inp.placeholder);
        put(o, "default", inp.default);
        put(o, "persist", inp.persist);
        inputsObj[inp.key] = o;
      }
    }
    acts[a.key] = mergeEntry(origAct, a, { label: a.label, confirm: a.confirm || undefined, display: a.display, type: a.type, inputs: inputsObj });
  }
  renames.push(rowNames(["actions"], actions));
  if (Object.keys(acts).length > 0) doc.actions = acts;
  else delete doc.actions;

  const origTerms = isPlainObject(doc.terminals) ? doc.terminals : {};
  const terminals = written(form.terminals, byKey);
  const terms: Record<string, unknown> = {};
  for (const t of terminals) {
    terms[t.key] = mergeEntry(rowIn(origTerms, t), t, { label: t.label, display: t.display });
  }
  renames.push(rowNames(["terminals"], terminals));
  if (Object.keys(terms).length > 0) doc.terminals = terms;
  else delete doc.terminals;

  const profiles = written(form.profiles, byKey);
  const profs: Record<string, string[]> = {};
  for (const p of profiles) {
    profs[p.key] = followServices(p.services, services, origSvcs);
  }
  renames.push(rowNames(["profiles"], profiles));
  if (Object.keys(profs).length > 0) doc.profiles = profs;
  else delete doc.profiles;

  return syncYaml(originalContent, doc, renames);
}
