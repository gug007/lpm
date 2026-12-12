// The models Claude Code and Codex offer, as each computer's own lpm reads them
// from the CLIs (agent_models in Rust): "" is this computer, any other key a
// paired one. Until a computer answers, or for a CLI it couldn't read, the
// lists types.ts shipped with stand in.

export type CatalogCLI = "claude" | "codex";

export interface CatalogModel {
  value: string;
  label: string;
  // The levels it takes, in the CLI's order; absent leaves the CLI-wide levels.
  efforts?: string[];
  fast?: boolean;
  // Runs when pinned, but the CLI's own picker doesn't offer it.
  hidden?: boolean;
}

export type AgentModelCatalog = Partial<Record<CatalogCLI, CatalogModel[] | null>>;

export const LOCAL_MACHINE = "";
// This computer's lists, kept from the last run so a pick of a model newer than
// the shipped lists is still recognized while the CLIs are read again.
const SAVED_KEY = "lpm:agent-models:v1";

let byMachine: Record<string, AgentModelCatalog> = readSaved();
let version = 0;
const listeners = new Set<() => void>();

function strings(v: unknown): string[] | undefined {
  return Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && !!s) : undefined;
}

function cleanList(v: unknown): CatalogModel[] | null {
  if (!Array.isArray(v)) return null;
  const models = v.flatMap((m): CatalogModel[] => {
    if (!m || typeof m !== "object") return [];
    const { value, label, efforts, fast, hidden } = m as Record<string, unknown>;
    if (typeof value !== "string" || !value) return [];
    return [
      {
        value,
        label: typeof label === "string" && label ? label : value,
        ...(strings(efforts) ? { efforts: strings(efforts) } : {}),
        ...(fast === true ? { fast: true } : {}),
        ...(hidden === true ? { hidden: true } : {}),
      },
    ];
  });
  return models.some((m) => !m.hidden) ? models : null;
}

function cleanCatalog(answer: unknown): AgentModelCatalog {
  const raw = (answer && typeof answer === "object" ? answer : {}) as Record<string, unknown>;
  return { claude: cleanList(raw.claude), codex: cleanList(raw.codex) };
}

function readSaved(): Record<string, AgentModelCatalog> {
  try {
    const saved = globalThis.localStorage?.getItem(SAVED_KEY);
    return saved ? { [LOCAL_MACHINE]: cleanCatalog(JSON.parse(saved)) } : {};
  } catch {
    return {};
  }
}

/** Takes a computer's answer, shape-checked, and tells listeners when it
 *  changed anything. A CLI it couldn't read this time keeps the list it last
 *  gave. */
export function setAgentModelCatalog(machine: string, answer: unknown): void {
  const fresh = cleanCatalog(answer);
  const prev = byMachine[machine];
  const next: AgentModelCatalog = {
    claude: fresh.claude ?? prev?.claude ?? null,
    codex: fresh.codex ?? prev?.codex ?? null,
  };
  const text = JSON.stringify(next);
  if (JSON.stringify(byMachine[machine]) === text) return;
  byMachine = { ...byMachine, [machine]: next };
  version++;
  if (machine === LOCAL_MACHINE) {
    try {
      globalThis.localStorage?.setItem(SAVED_KEY, text);
    } catch {
      /* the lists are read again next run anyway */
    }
  }
  listeners.forEach((fn) => fn());
}

/** The models `machine` offers for `cli`, hidden ones included; this
 *  computer's when that one hasn't answered, null when neither has. */
export function catalogModels(cli: CatalogCLI, machine = LOCAL_MACHINE): CatalogModel[] | null {
  return byMachine[machine]?.[cli] ?? byMachine[LOCAL_MACHINE]?.[cli] ?? null;
}

/** What any computer says about `model`, this one first: a model id means the
 *  same model wherever it runs, so its label, levels and speed are shared. */
export function catalogModel(cli: CatalogCLI, model: string): CatalogModel | null {
  if (!model) return null;
  const machines = [LOCAL_MACHINE, ...Object.keys(byMachine).filter((m) => m !== LOCAL_MACHINE)];
  for (const machine of machines) {
    const found = byMachine[machine]?.[cli]?.find((m) => m.value === model);
    if (found) return found;
  }
  return null;
}

/** Every Claude family any computer's Claude Code has listed: "fable". */
export function catalogFamilies(): string[] {
  const all = Object.values(byMachine).flatMap((c) => c.claude ?? []);
  return [...new Set(all.map((m) => m.value).filter((v) => /^[a-z]+$/.test(v)))];
}

const EFFORT_LABELS: Record<string, string> = {
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra High",
  max: "Max",
  ultra: "Ultra",
};

/** A level a CLI listed, named as lpm's menus name it. */
export function effortOption(value: string): { value: string; label: string } {
  return { value, label: EFFORT_LABELS[value] ?? value[0].toUpperCase() + value.slice(1) };
}

export function agentModelCatalogVersion(): number {
  return version;
}

export function subscribeAgentModelCatalog(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
