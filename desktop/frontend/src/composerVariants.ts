import { TransformText } from "../bridge/commands";
import { isCanceledError, type AIGenerationRunner } from "./hooks/useAIGeneration";
import { aiLimitStop } from "./aiLimit";
import { aiLimitAutoRetry, toastAIError } from "./aiLimitToast";
import { toast } from "./notifications/toast";
import type { ToastId } from "./notifications/types";
import { partNote, type PromptPart } from "./composerPart";
import { keepTitle, titleNote } from "./composerTitle";
import type { ComposerAction } from "./store/composerActions";
import { getSettings } from "./store/settings";
import { aiEffectiveEffort, aiEffectiveFast, type AICLI } from "./types";
import type { AIPicker } from "./hooks/useAIPicker";

// Upper bound on how many rewrites a single action can request at once. Small so
// the variant picker stays scannable and we don't fan out into an unbounded pile
// of parallel CLI runs.
export const MAX_VARIANTS = 5;

// The resolved AI selection a transform runs with, read at run time so the live
// picker choice (settings first, else the composer's own picker) always wins.
export interface TransformParams {
  cli: AICLI;
  model: string;
  effort: string;
  fast: boolean;
}

export function resolveTransformParams(ai: AIPicker): TransformParams {
  const s = getSettings();
  const cli = (s.aiCli as AICLI) || ai.selectedCLI;
  const model = s.aiModel ?? ai.selectedModel;
  const effort = s.aiEffort ?? ai.selectedEffort;
  const fast = s.aiFast ?? ai.selectedFast;
  return {
    cli,
    model,
    effort: aiEffectiveEffort(cli, model, effort),
    fast: aiEffectiveFast(cli, model, fast),
  };
}

export function clampVariantCount(count: number): number {
  return Math.max(1, Math.min(MAX_VARIANTS, Math.round(count)));
}

// Nudge each parallel run toward a genuinely different rewrite so the picker
// isn't three near-identical outputs — the instruction still leads, this only
// steers diversity.
function variantInstruction(instruction: string, index: number, total: number): string {
  return `${instruction}\n\nGenerate variation ${index + 1} of ${total}: produce a distinct rewrite that differs meaningfully from the other variations in wording, structure, and emphasis, while fully following the instruction above.`;
}

// Run the action `count` times in parallel and return the non-empty rewrites.
// Partial failures are dropped so a few dead runs still yield choices; only when
// every run fails do we surface the first error to the caller. `genIds` carries
// one id per run so the caller's stop control can reap the whole fan-out.
export async function generateVariants(
  projectName: string | null,
  cwd: string,
  params: TransformParams,
  instruction: string,
  text: string,
  count: number,
  genIds: string[] = [],
): Promise<string[]> {
  const n = clampVariantCount(count);
  const runs = Array.from({ length: n }, (_, i) =>
    TransformText(
      projectName,
      cwd,
      params.cli,
      params.model,
      params.effort,
      params.fast,
      n === 1 ? instruction : variantInstruction(instruction, i, n),
      text,
      genIds[i] ?? "",
    ),
  );
  const settled = await Promise.allSettled(runs);
  const ok = settled
    .filter((r): r is PromiseFulfilledResult<unknown> => r.status === "fulfilled")
    .map((r) => (typeof r.value === "string" ? r.value.trim() : ""))
    .filter((t) => t.length > 0);
  if (ok.length === 0) {
    const failed = settled.find((r) => r.status === "rejected");
    if (failed && failed.status === "rejected") throw failed.reason;
  }
  return ok;
}

interface ActionRewrite {
  gen: AIGenerationRunner;
  projectName: string | null;
  cwd: string;
  ai: AIPicker;
  action: ComposerAction;
  value: string;
  count: number;
  onText: (text: string) => void;
  onVariants: (list: string[]) => void;
  titled?: boolean;
  // Set when `value` is only part of the prompt.
  part?: PromptPart;
  // A retry after a Claude limit, on this account.
  account?: string;
  // The same action again on the prompt as it is by then, on `account` after a
  // Claude limit.
  again: (account?: string) => void;
  // The failure's toast, for a caller that takes it down with its field.
  toastId?: ToastId;
}

// Runs a composer action over `value`: one rewrite goes to `onText`, several to
// `onVariants`. An empty answer or a failure reads as a toast; a stop is silent.
export async function rewriteWithAction(rewrite: ActionRewrite): Promise<void> {
  const { gen, projectName, cwd, ai, action, value, count, onText, onVariants, titled, part, account, again, toastId } = rewrite;
  const instruction = action.instruction + (titled ? titleNote(value) : "") + (part ? partNote(part) : "");
  const kept = (text: string) => (titled ? keepTitle(value, text) : text);
  if (account) gen.onAccount(account);
  try {
    const params = resolveTransformParams(ai);
    if (count <= 1) {
      const out = await gen.run((genId) =>
        TransformText(
          projectName,
          cwd,
          params.cli,
          params.model,
          params.effort,
          params.fast,
          instruction,
          value,
          genId,
        ),
      );
      const text = typeof out === "string" ? out.trim() : "";
      if (text) onText(kept(text));
      else toast.error("AI returned an empty response");
    } else {
      const list = await gen.runAll(count, (genIds) =>
        generateVariants(projectName, cwd, params, instruction, value, count, genIds),
      );
      if (list.length > 0) onVariants(list.map(kept));
      else toast.error("AI returned an empty response");
    }
  } catch (err) {
    if (isCanceledError(err)) return;
    const why = err instanceof Error ? err.message : String(err);
    const stop = aiLimitStop(err);
    if (!stop) {
      toast.error(`Couldn't rewrite the prompt: ${why}`, { id: toastId, retry: () => again() });
      return;
    }
    const auto = account ? null : aiLimitAutoRetry(stop, ai.aiCLIs);
    if (auto?.account) return rewriteWithAction({ ...rewrite, account: auto.account });
    toastAIError(err, why, {
      installed: ai.aiCLIs,
      accountsOnly: true,
      retry: (r) => r.account && again(r.account),
    });
  }
}
