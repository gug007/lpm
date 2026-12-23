import YAML from "yaml";
import { inputsMap } from "./inputsMap";

export interface ServiceEntry {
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

function parseEntry(
  key: string,
  v: unknown,
): { key: string; originalKey: string; cmd: string; cwd: string; env: [string, string][] } {
  const isStr = typeof v === "string";
  const obj = isStr ? {} : (v as Record<string, unknown>);
  return {
    key,
    originalKey: key,
    cmd: isStr ? (v as string) : str(obj.cmd),
    cwd: str(obj.cwd),
    env: Object.entries((obj.env as Record<string, string>) || {}),
  };
}

export function parseYaml(yaml: string): ConfigForm {
  const raw = YAML.parse(yaml) || {};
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
    services: Object.entries((raw.services as Record<string, unknown>) || {}).map(([key, v]) => {
      const base = parseEntry(key, v);
      const obj = typeof v === "string" ? {} : (v as Record<string, unknown>);
      return { ...base, port: obj.port ? String(obj.port) : "" };
    }),
    actions: Object.entries((raw.actions as Record<string, unknown>) || {}).map(([key, v]) => {
      const base = parseEntry(key, v);
      const obj = typeof v === "string" ? {} : (v as Record<string, unknown>);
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
      const base = parseEntry(key, v);
      const obj = typeof v === "string" ? {} : (v as Record<string, unknown>);
      return { ...base, label: str(obj.label), display: str(obj.display) };
    }),
    profiles: Object.entries((raw.profiles as Record<string, string[]>) || {}).map(([key, v]) => ({
      key,
      services: Array.isArray(v) ? v : [],
    })),
  };
}

// A port that isn't a number is written as typed, so the save is refused with
// a message naming it instead of the port silently disappearing.
function portValue(port: string): number | string {
  const text = port.trim();
  return /^\d+$/.test(text) ? Number(text) : text;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function mergeEntry(
  original: unknown,
  entry: { cmd: string; cwd: string; env: [string, string][] },
  extras: Record<string, unknown>,
): string | Record<string, unknown> {
  const obj: Record<string, unknown> = isPlainObject(original) ? { ...original } : {};

  obj.cmd = entry.cmd;
  if (entry.cwd) obj.cwd = entry.cwd;
  else delete obj.cwd;
  const env = written(entry.env, ([k]) => k);
  if (env.length > 0) obj.env = Object.fromEntries(env);
  else delete obj.env;

  for (const [k, v] of Object.entries(extras)) {
    if (v) obj[k] = v;
    else delete obj[k];
  }

  const keys = Object.keys(obj);
  if (keys.length === 1 && keys[0] === "cmd") return obj.cmd as string;
  return obj;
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

  // "" is written out on every project: it means the main login only, which
  // an absent key no longer does (that is the main accounts).
  if (form.claudeAccount === null) delete doc.claudeAccount;
  else doc.claudeAccount = form.claudeAccount;
  if (form.claudeAccounts === null) delete doc.claudeAccounts;
  else doc.claudeAccounts = form.claudeAccounts;
  if (form.codexAccount === null) delete doc.codexAccount;
  else doc.codexAccount = form.codexAccount;

  const origSvcs = isPlainObject(doc.services) ? doc.services : {};
  const svcs: Record<string, unknown> = {};
  for (const s of written(form.services, byKey)) {
    svcs[s.key] = mergeEntry(origSvcs[s.originalKey ?? s.key], s, { port: portValue(s.port) });
  }
  if (Object.keys(svcs).length > 0) doc.services = svcs;
  else delete doc.services;

  const origActs = isPlainObject(doc.actions) ? doc.actions : {};
  const acts: Record<string, unknown> = {};
  for (const a of written(form.actions, byKey)) {
    const origAct = origActs[a.originalKey ?? a.key];
    const origInputs = isPlainObject(origAct) ? inputsMap(origAct.inputs) : {};
    let inputsObj: Record<string, unknown> | undefined;
    const inputs = written(a.inputs, byKey);
    if (inputs.length > 0) {
      inputsObj = {};
      for (const inp of inputs) {
        const origInp = origInputs[inp.originalKey ?? inp.key];
        const o: Record<string, unknown> = isPlainObject(origInp) ? { ...origInp } : {};
        if (inp.label) o.label = inp.label;
        else delete o.label;
        if (inp.type && inp.type !== "text") o.type = inp.type;
        else delete o.type;
        if (inp.required) o.required = true;
        else delete o.required;
        if (inp.placeholder) o.placeholder = inp.placeholder;
        else delete o.placeholder;
        if (inp.default) o.default = inp.default;
        else delete o.default;
        if (inp.persist) o.persist = true;
        else delete o.persist;
        inputsObj[inp.key] = o;
      }
    }
    acts[a.key] = mergeEntry(origAct, a, { label: a.label, confirm: a.confirm || undefined, display: a.display, type: a.type, inputs: inputsObj });
  }
  if (Object.keys(acts).length > 0) doc.actions = acts;
  else delete doc.actions;

  const origTerms = isPlainObject(doc.terminals) ? doc.terminals : {};
  const terms: Record<string, unknown> = {};
  for (const t of written(form.terminals, byKey)) {
    terms[t.key] = mergeEntry(origTerms[t.originalKey ?? t.key], t, { label: t.label, display: t.display });
  }
  if (Object.keys(terms).length > 0) doc.terminals = terms;
  else delete doc.terminals;

  const profs: Record<string, string[]> = {};
  for (const p of written(form.profiles, byKey)) {
    profs[p.key] = p.services.filter(Boolean);
  }
  if (Object.keys(profs).length > 0) doc.profiles = profs;
  else delete doc.profiles;

  return YAML.stringify(doc, { lineWidth: 0 });
}
