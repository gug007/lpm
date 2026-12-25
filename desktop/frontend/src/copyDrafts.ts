import { effortLabel, modelLabel, EMPTY_PICK, type ModelPick, type SwitchableCLI } from "./agentModelSwitch";
import type { OpenIssue } from "./issues";
import type { CopyOverride } from "./types";

// One copy the duplicate dialog is about to make. A `null` label or About is
// one nobody has typed in: the field shows an automatic value worked out from
// the rest (copyLabels, copyAbouts), so it follows the issue or the model
// picked and goes back once that is taken away.
export interface CopyDraft {
  typedLabel: string | null;
  typedAbout: string | null;
  // What its folder is named after (`<original>-<id>`), fixed when the draft was
  // made so a label never renames the folder.
  folderId: string;
  // `null` runs the shared default.
  override: CopyOverride | null;
  // The project it's duplicated from: the source itself, or the same project on
  // another connected computer.
  target: string;
  // The model its agent starts with when it runs the shared default; an empty
  // pick launches exactly what run #1 did.
  model: ModelPick;
}

export type DraftIssue = Pick<OpenIssue, "number" | "title" | "url">;

export interface AutoNames {
  // The original's name in the sidebar; "" leaves every copy unnamed.
  base: string;
  // The agent the shared run starts, when it can start on a picked model.
  cli?: SwitchableCLI | null;
  issue?: DraftIssue | null;
  // Labels other projects already go by.
  taken?: Iterable<string>;
}

// Mirror the backend's id alphabet: the backend names the copy's folder from
// this id when it accepts it.
const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function randomId6(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join("");
}

export function newCopyDraft(target: string): CopyDraft {
  return { typedLabel: null, typedAbout: null, folderId: randomId6(), override: null, target, model: EMPTY_PICK };
}

const defaultLabel = (base: string, copy: CopyDraft) => (base ? `${base}-${copy.folderId}` : "");

export const issueLabel = (issue: DraftIssue) => `#${issue.number} ${issue.title.trim()}`;

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.]+/gu, "-")
    .replace(/^-+|-+$/g, "");

// The model picked for a copy, as the end of its label. The level joins it when
// the model alone doesn't tell the copies apart, or none was picked.
function modelSuffix(copy: CopyDraft, copies: CopyDraft[], cli: SwitchableCLI): string {
  if (copy.override) return "";
  const { model, effort } = copy.model;
  const level = effort ? slug(effortLabel(cli, model, effort)) : "";
  if (!model) return level;
  const shared = copies.some((c) => c !== copy && !c.override && c.model.model === model);
  return [slug(modelLabel(cli, model)), shared && level].filter(Boolean).join("-");
}

// The label each copy's field shows, index-aligned.
export function copyLabels(copies: CopyDraft[], { base, cli, issue, taken }: AutoNames): string[] {
  const used = new Set(taken);
  for (const c of copies) if (c.typedLabel?.trim()) used.add(c.typedLabel.trim());
  const unique = (name: string, gap: string) => {
    let out = name;
    for (let n = 2; used.has(out); n++) out = `${name}${gap}${n}`;
    used.add(out);
    return out;
  };
  return copies.map((copy) => {
    if (copy.typedLabel !== null) return copy.typedLabel;
    if (!base) return "";
    if (issue) return unique(issueLabel(issue), " ");
    const suffix = cli ? modelSuffix(copy, copies, cli) : "";
    return suffix ? unique(`${base}-${suffix}`, "-") : defaultLabel(base, copy);
  });
}

// What each copy is saved under. A label left at the project's name and the
// copy's id is left unset, so the copy keeps following the original's name.
export function labelsToSave(copies: CopyDraft[], names: AutoNames): string[] {
  return copyLabels(copies, names).map((label, i) => {
    const text = label.trim();
    return text === defaultLabel(names.base, copies[i]) ? "" : text;
  });
}

// The About each copy's field shows, index-aligned.
export const copyAbouts = (copies: CopyDraft[], issue?: DraftIssue | null): string[] =>
  copies.map((copy) => copy.typedAbout ?? issue?.url ?? "");
