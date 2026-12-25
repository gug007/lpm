import type { UsageBreakdown } from "../../types";
import { modelLabel } from "../../agentModelSwitch";
import { claudeModelName } from "../../claudeReadback";
import { estimateModelCost, hasListedRate } from "./statsCost";

/** One model of the Breakdown card's list. */
export interface ModelRow {
  key: string;
  name: string;
  provider: string;
  /** The ids its usage was logged under: dated and undated ones are one model. */
  ids: string[];
  tokens: number;
  /** Of every model's tokens together. */
  share: number;
  /** At API list prices; null when lpm has no price for it. */
  cost: number | null;
}

const DATE_SUFFIX = /[-@](\d{8}|\d{4}-\d{2}-\d{2})(?!\d)/;

const titled = (word: string) => word[0].toUpperCase() + word.slice(1).toLowerCase();

// Ids from before Claude 4 name the version first: "claude-3-5-sonnet".
function olderClaudeName(id: string): string {
  const found = /claude-(\d+(?:-\d+)?)-([a-z]+)/i.exec(id);
  return found ? `${titled(found[2])} ${found[1].replace("-", ".")}` : "";
}

// A GPT no Codex list names any more: "gpt-5.1-codex-max" is "GPT-5.1 Codex Max".
function gptName(id: string): string {
  const found = /^gpt-(\d+(?:\.\d+)*)((?:-[a-z]+)*)$/i.exec(id);
  if (!found) return "";
  return [`GPT-${found[1]}`, ...found[2].split("-").filter(Boolean).map(titled)].join(" ");
}

/** A logged model id as people know the model: "claude-haiku-4-5-20251001" is
 *  "Haiku 4.5", "gpt-5.6-sol" is "GPT-5.6 Sol". Anything else keeps its id. */
export function usageModelName(model: string): string {
  const id = model.replace(DATE_SUFFIX, "");
  const listed = modelLabel("codex", id);
  if (listed !== id) return listed;
  return claudeModelName(id) || olderClaudeName(id) || gptName(id) || id;
}

/** The models in view, the one that cost the most first. One without a price is
 *  placed by the stand-in rate the page's total counts it at. */
export function modelRows(models: UsageBreakdown[]): ModelRow[] {
  const rows = new Map<string, ModelRow & { estimate: number }>();
  for (const model of models) {
    if (model.tokens.totalTokens <= 0) continue;
    const provider = model.provider ?? "";
    const name = usageModelName(model.key);
    const key = `${provider}:${name}`;
    let row = rows.get(key);
    if (!row) {
      row = { key, name, provider, ids: [], tokens: 0, share: 0, cost: 0, estimate: 0 };
      rows.set(key, row);
    }
    const estimate = estimateModelCost(
      model.tokens,
      model.key,
      model.provider,
      model.fast,
      model.longContext,
    );
    if (!row.ids.includes(model.key)) row.ids.push(model.key);
    row.tokens += model.tokens.totalTokens;
    row.estimate += estimate;
    row.cost = row.cost === null || !hasListedRate(model.key) ? null : row.cost + estimate;
  }
  const total = [...rows.values()].reduce((sum, row) => sum + row.tokens, 0);
  return [...rows.values()]
    .sort((a, b) => b.estimate - a.estimate || b.tokens - a.tokens || a.name.localeCompare(b.name))
    .map(({ estimate: _estimate, ...row }) => ({ ...row, share: row.tokens / Math.max(1, total) }));
}
