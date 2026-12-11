import { emptyTokens } from "../../components/stats/usageFold";
import { turnCost } from "../../conversation/replyMeta";
import type { ConversationItem, ConversationUsage, TurnStats } from "../../conversation/types";
import type { TokenUsage } from "../../types";
import type { AgentKind, AgentStep } from "../seed/types";

/** What a session holds before its first prompt: the system prompt and tools. */
const BASE = 14_000;
const WINDOW = { claude: 200_000, codex: 258_400 } as const;
/** What Codex counts as its own, out of the meter's reach. */
const CODEX_BASELINE = 12_000;

// The model and level a demo session's turn ran on, as its transcript names
// them: Claude by model id, Codex by slug, OpenCode by its maker's id.
export function demoTurn(kind: AgentKind, model: string, effort?: string): TurnStats | undefined {
  if (kind === "claude") return { model: `claude-${model.toLowerCase().replace(/[ .]/g, "-")}`, effort };
  if (kind === "codex") return { model, effort };
  if (kind === "opencode") return { model: model.replace(/^anthropic\//, "claude-").replace(/^.*\//, ""), effort };
  return undefined;
}

// A turn's tokens once a step is done: each re-reads the conversation from the
// cache and writes a little, more for a step with words.
export function withStep(tokens: TokenUsage = emptyTokens(), step: AgentStep, context: number): TokenUsage {
  const wrote = step.kind === "text" ? 220 + step.text.length / 3 : step.kind === "thinking" ? 480 : 160;
  const fresh = step.kind === "tool" ? 1_400 : 300;
  const output = tokens.outputTokens + Math.round(wrote);
  const read = tokens.cacheReadInputTokens + context;
  const input = tokens.inputTokens + context + fresh;
  return {
    ...tokens,
    inputTokens: input,
    cachedInputTokens: read,
    cacheReadInputTokens: read,
    cacheCreationInputTokens: tokens.cacheCreationInputTokens + fresh,
    outputTokens: output,
    totalTokens: input + output,
  };
}

// How much of the window a demo session's conversation fills.
export function contextOf(items: ConversationItem[]): number {
  let used = BASE;
  for (const item of items) {
    if (item.kind === "prompt") used += 40 + item.text.length / 3;
    else if (item.kind === "text") used += 220 + item.text.length / 3;
    else used += 1_560;
  }
  return Math.round(used);
}

// The context meter's reading for a demo session, as the Mac's feed sends it.
export function demoUsage(items: ConversationItem[], provider: "claude" | "codex"): ConversationUsage | undefined {
  if (items.length === 0) return undefined;
  const window = WINDOW[provider];
  const used = Math.min(contextOf(items), Math.round(window * 0.97));
  const left =
    provider === "codex"
      ? Math.round(((window - used) / (window - CODEX_BASELINE)) * 100)
      : Math.round(((window - used) / window) * 100);
  if (provider === "codex") return { used, window, left: Math.min(100, left) };
  let cost = 0;
  for (const item of items) {
    if (item.kind === "prompt" && item.turn) cost += turnCost(provider, item.turn) ?? 0;
  }
  return { used, window, left, ...(cost > 0 && { cost }) };
}
