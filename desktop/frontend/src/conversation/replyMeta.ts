import { isAgentSessionProvider, type AgentSessionProvider } from "../agentSession";
import { claudeModelName, claudeModelValue } from "../claudeReadback";
import { effortLabel, modelLabel } from "../agentModelSwitch";
import { estimateModelCost } from "../components/stats/statsCost";
import { count } from "../count";
import { capitalized } from "../generate";
import { formatCost, formatDuration } from "../jobsFormat";
import { clockLabel } from "../sendLater/time";
import type { TokenUsage } from "../types";
import type { ReplyDetail } from "./replyFooter";
import { startsTurn, turnStats } from "./teammates";
import { changedFiles, filesTotal, type ChangedFile } from "./turnEnd";
import { turnUndoOf, type TurnUndo } from "../undoTurn/undoTurn";
import type { ConversationItem, TextItem, TurnStats } from "./types";

/** What a finished turn's reply ran on and took, said beside its actions. */
export interface ReplyMeta {
  turn?: TurnStats;
  /** When the reply was written. */
  at?: number;
  /** Seconds the turn took, from its prompt to its reply. */
  worked?: number;
  /** The files the turn changed. */
  files?: ChangedFile[];
  /** The turn's work line, over the reply, says how long it worked. */
  workLine?: true;
  /** lpm saved the files before the turn, so it can be undone. */
  undo?: TurnUndo;
}

// `withFiles` false when something else under the reply says the files.
export function replyMetaOf(
  turn: ConversationItem[],
  reply: TextItem[] | undefined,
  worked: number | undefined,
  withFiles = true,
  workLine = false,
): ReplyMeta | undefined {
  const last = reply?.at(-1);
  if (!last) return undefined;
  const stats = turnStats(turn[0]);
  const started = startsTurn(turn[0]);
  const meta: ReplyMeta = {};
  if (stats) meta.turn = stats;
  if (last.at !== undefined) meta.at = last.at;
  if (worked !== undefined) meta.worked = worked;
  const files = started && withFiles ? changedFiles(turn, 1) : undefined;
  if (files) meta.files = files;
  const undo = turnUndoOf(turn[0], turn, files);
  if (undo) meta.undo = undo;
  if (Object.keys(meta).length === 0) return undefined;
  if (workLine) meta.workLine = true;
  return meta;
}

export const sameMeta = (a?: ReplyMeta, b?: ReplyMeta) => a === b || JSON.stringify(a) === JSON.stringify(b);

// "18.4k", "1.2M".
export function tokenCount(n: number): string {
  if (n < 1000) return `${n}`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

// "18.4k tokens".
export const tokensLabel = (n: number) => `${tokenCount(n)} tokens`;

export type MetaProvider = AgentSessionProvider;

export const metaProviderOf = (provider: string | undefined): MetaProvider =>
  isAgentSessionProvider(provider) ? provider : "claude";

// OpenCode runs anyone's model, named as its maker names it where lpm knows it.
function modelOf(provider: MetaProvider, model: string): string {
  const named = provider === "codex" ? "" : claudeModelName(model);
  return named || (provider === "claude" ? model : modelLabel("codex", model));
}

function effortOf(provider: MetaProvider, model: string, effort: string): string {
  if (provider === "opencode") return capitalized(effort);
  const value = provider === "claude" ? claudeModelValue(model) : model;
  return capitalized(effortLabel(provider, value, effort));
}

/** What a turn's tokens would cost at API prices, as the usage view prices them;
 *  the prices of most models OpenCode runs aren't known. */
export function turnCost(provider: MetaProvider, turn: TurnStats): number | undefined {
  if (!turn.tokens || !turn.model || provider === "opencode") return undefined;
  return estimateModelCost(turn.tokens, turn.model, provider, turn.fast);
}

export interface MetaPart {
  item: ReplyDetail;
  text: string;
  /** The lines the turn's files gained and lost. */
  lines?: { added: number; removed: number };
}

// "Worked 2m 14s", "3 files", "Fable 5.2", "High", "18.4k tokens", "$0.42", "8:05 PM".
export function metaParts(provider: MetaProvider, meta: ReplyMeta): MetaPart[] {
  const parts: MetaPart[] = [];
  const turn = meta.turn ?? {};
  if (meta.worked !== undefined) parts.push({ item: "worked", text: `Worked ${formatDuration(meta.worked)}` });
  if (meta.files?.length) {
    const lines = { added: filesTotal(meta.files, "added"), removed: filesTotal(meta.files, "removed") };
    parts.push({ item: "files", text: count(meta.files.length, "file", "files"), lines });
  }
  if (turn.model) parts.push({ item: "model", text: modelOf(provider, turn.model) });
  if (turn.effort) parts.push({ item: "effort", text: effortOf(provider, turn.model ?? "", turn.effort) });
  if (turn.tokens && turn.tokens.outputTokens > 0) {
    parts.push({ item: "tokens", text: tokensLabel(turn.tokens.outputTokens) });
  }
  const cost = turnCost(provider, turn);
  if (cost !== undefined && cost > 0) {
    parts.push({ item: "cost", text: formatCost(cost) });
  }
  if (meta.at !== undefined) parts.push({ item: "time", text: clockLabel(meta.at) });
  return parts;
}

export function tokensTitle(tokens: TokenUsage): string {
  const read = tokens.cacheReadInputTokens;
  const fresh = Math.max(0, tokens.inputTokens - read);
  return [
    `${tokenCount(tokens.outputTokens)} written`,
    `${tokenCount(fresh)} read new`,
    read > 0 && `${tokenCount(read)} read from cache`,
  ]
    .filter(Boolean)
    .join(" · ");
}
