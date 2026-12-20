import type { InstructionKind } from "./components/settings/machineCommands";
import {
  DEFAULT_BRANCH_NAME_INSTRUCTIONS,
  DEFAULT_COMMIT_INSTRUCTIONS,
  DEFAULT_PR_DESCRIPTION_INSTRUCTIONS,
  DEFAULT_PR_TITLE_INSTRUCTIONS,
} from "./aiInstructions";

export type InstructionsTarget = "commit" | "pr" | "branch";

export type InstructionsSource = "project" | "global" | "repo" | "default";

export interface InstructionsPart {
  // The per-project file key (INSTRUCTION_KEYS in templates.rs).
  key: string;
  machineKind: InstructionKind;
  label: string;
  fallback: string;
}

export const INSTRUCTION_PARTS: Record<InstructionsTarget, InstructionsPart[]> = {
  commit: [
    { key: "commit", machineKind: "commit", label: "Commit message", fallback: DEFAULT_COMMIT_INSTRUCTIONS },
  ],
  pr: [
    { key: "pr-title", machineKind: "prTitle", label: "Title", fallback: DEFAULT_PR_TITLE_INSTRUCTIONS },
    {
      key: "pr-description",
      machineKind: "prDescription",
      label: "Description",
      fallback: DEFAULT_PR_DESCRIPTION_INSTRUCTIONS,
    },
  ],
  branch: [
    {
      key: "branch-name",
      machineKind: "branchName",
      label: "Branch name",
      fallback: DEFAULT_BRANCH_NAME_INSTRUCTIONS,
    },
  ],
};

export const SOURCE_LABEL: Record<InstructionsSource, string> = {
  project: "Project (custom)",
  global: "Global",
  repo: "Repo rules",
  default: "Default",
};

export interface PartInEffect {
  label: string;
  text: string;
  source: InstructionsSource;
}

export interface InstructionsInEffect {
  source: InstructionsSource;
  parts: PartInEffect[];
  // Whether the project takes the global instructions, or null on a computer
  // whose lpm can't turn them off for one project.
  useGlobal: boolean | null;
  // Whether there are global instructions for the project to take.
  globalSet: boolean;
}

// RepoRules in instruction_rules.rs.
export interface RepoRules {
  useGlobal: boolean;
  files: Record<string, string[]>;
}

// Null for the error an older lpm on a connected computer answers with.
export function asRepoRules(value: unknown): RepoRules | null {
  const rules = value as Partial<RepoRules> | null | undefined;
  if (typeof rules?.useGlobal !== "boolean") return null;
  return { useGlobal: rules.useGlobal, files: rules.files ?? {} };
}

const isBlank = (text: string) => text.trim() === "";

const listFormat = new Intl.ListFormat("en", { type: "conjunction" });

// The global editor starts out holding the default text, so a global text that
// is still just that counts as none.
function globalIsSet(part: InstructionsPart, global: string): boolean {
  return !isBlank(global) && global.trim() !== part.fallback.trim();
}

// prompt_block in instruction_rules.rs: the project's text when it isn't blank,
// else the machine's unless the project turned it off, else the repo's own
// rules, else the built-in ones.
export function partInEffect(
  part: InstructionsPart,
  own: string,
  global: string,
  rules: RepoRules | null,
): PartInEffect {
  const { label } = part;
  if (!isBlank(own)) return { label, text: own.trim(), source: "project" };
  if (globalIsSet(part, global) && rules?.useGlobal !== false) {
    return { label, text: global.trim(), source: "global" };
  }
  const files = rules?.files[part.key] ?? [];
  if (files.length > 0) {
    return { label, text: `Follows ${listFormat.format(files)}, then lpm's default.`, source: "repo" };
  }
  return { label, text: part.fallback, source: "default" };
}

const BY_STRENGTH: InstructionsSource[] = ["project", "global", "repo", "default"];

export function instructionsInEffect(
  target: InstructionsTarget,
  texts: { own: string; global: string }[],
  rules: RepoRules | null,
): InstructionsInEffect {
  const defs = INSTRUCTION_PARTS[target];
  const parts = defs.map((part, i) => partInEffect(part, texts[i].own, texts[i].global, rules));
  return {
    source: BY_STRENGTH.find((source) => parts.some((p) => p.source === source)) ?? "default",
    parts,
    useGlobal: rules?.useGlobal ?? null,
    globalSet: defs.some((part, i) => globalIsSet(part, texts[i].global)),
  };
}

export function insertDefault(content: string, fallback: string): string {
  if (isBlank(content)) return fallback;
  return `${content.trimEnd()}\n${fallback}`;
}

// Saving the default text itself stores nothing, so the built-in rules keep
// applying (and keep up with lpm's own updates to them).
export function globalTextToSave(content: string, fallback: string): string {
  return content.trim() === fallback.trim() ? "" : content;
}
