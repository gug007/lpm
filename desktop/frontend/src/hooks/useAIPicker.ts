import { useCallback, useEffect, useState } from "react";
import { CheckAICLIs, PeerInvoke } from "../../bridge/commands";
import type { main } from "../../bridge/models";
import { peerSlugOf } from "../peer/markers";
import type { AIRetry } from "../aiLimit";
import {
  AI_CLI_OPTIONS,
  aiDefaultModel,
  aiEffectiveEffort,
  aiEffectiveFast,
  aiEfforts,
  aiPickLabel,
  resolveAIPick,
  type AICLI,
} from "../types";
import { getSettings, saveSettings } from "../store/settings";

const DEFAULT_CLI: AICLI = "claude";

// Which AI CLIs are installed where a generation runs: this Mac, or the paired
// machine `scope` (a project name or folder) is on.
export function checkAICLIs(scope?: string | null): Promise<main.AICLIAvailability> {
  return checkMachineAICLIs(peerSlugOf(scope));
}

const checking = new Map<string | null, Promise<main.AICLIAvailability>>();

// Which AI CLIs are installed on this machine, or on the connected one `slug`.
// Everyone who asks while it's looked up shares the answer.
export function checkMachineAICLIs(slug: string | null): Promise<main.AICLIAvailability> {
  const asked = checking.get(slug);
  if (asked) return asked;
  const check = Promise.resolve(slug ? PeerInvoke(slug, "check_aicl_is", {}) : CheckAICLIs()).finally(() =>
    checking.delete(slug),
  );
  checking.set(slug, check);
  return check;
}

export function aiAvailability(a: main.AICLIAvailability): Record<string, boolean> {
  return { claude: a.claude, codex: a.codex, gemini: a.gemini, opencode: a.opencode };
}

// Switching model drops an effort the new one can't take — Codex's top levels
// are model-bound. CLIs with no effort control at all keep it parked so hopping
// through one doesn't lose the setting.
export function clampEffort(cli: AICLI, model: string, effort: string): string {
  if (aiEfforts(cli, model).length === 0) return effort;
  return aiEffectiveEffort(cli, model, effort);
}

export interface AIPicker {
  aiCLIs: Record<string, boolean>;
  anyAvailable: boolean;
  selectedCLI: AICLI;
  selectedModel: string;
  selectedEffort: string;
  selectedFast: boolean;
  cliLabel: string;
  // The Claude account this window's runs start on; null leaves it to the
  // project's accounts. Not saved: each opening starts from the project's.
  selectedAccount: string | null;
  selectAI: (cli: AICLI, model: string) => void;
  selectEffort: (cli: AICLI, effort: string) => void;
  selectFast: (cli: AICLI, fast: boolean) => void;
  selectAccount: (account: string | null) => void;
}

/** What one run uses. */
export interface AIRunPick {
  cli: AICLI;
  model: string;
  effort: string;
  fast: boolean;
  // The Claude account it starts on, or null for the project's pick.
  account: string | null;
}

/** The picker's choice, or a retry's account, agent or Claude model in its
 *  place. Another agent runs on its own default model. */
export function aiRunPick(ai: AIPicker, retry?: AIRetry): AIRunPick {
  if (retry?.cli && retry.cli !== ai.selectedCLI) {
    const account = retry.cli === "claude" ? (retry.account ?? null) : null;
    return { cli: retry.cli, model: retry.model ?? "", effort: "", fast: false, account };
  }
  const cli = ai.selectedCLI;
  const model = cli === "claude" && retry?.model !== undefined ? retry.model : ai.selectedModel;
  return {
    cli,
    model,
    effort: aiEffectiveEffort(cli, model, ai.selectedEffort),
    fast: aiEffectiveFast(cli, model, ai.selectedFast),
    account: cli === "claude" ? (retry?.account ?? ai.selectedAccount) : null,
  };
}

// Pass `active` true once the consumer is visible so the CLI availability
// check only fires while it matters. `scope` is the project name or folder the
// generation runs in: a paired machine's offers the CLIs installed there.
export function useAIPicker(active: boolean, scope?: string | null): AIPicker {
  const [aiCLIs, setAiCLIs] = useState<Record<string, boolean>>({});
  const [selectedCLI, setSelectedCLI] = useState<AICLI>(
    () => (getSettings().aiCli as AICLI) || DEFAULT_CLI,
  );
  const [selectedModel, setSelectedModel] = useState<string>(
    () => getSettings().aiModel ?? aiDefaultModel(DEFAULT_CLI),
  );
  const [selectedEffort, setSelectedEffort] = useState<string>(
    () => getSettings().aiEffort ?? "",
  );
  const [selectedFast, setSelectedFast] = useState<boolean>(
    () => getSettings().aiFast ?? false,
  );
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null);

  // A picker stays mounted while closed, and Settings › Agents changes the same
  // pick, so each opening starts from what is saved.
  useEffect(() => {
    if (!active) return;
    const saved = getSettings();
    setSelectedCLI((saved.aiCli as AICLI) || DEFAULT_CLI);
    setSelectedModel(saved.aiModel ?? aiDefaultModel(DEFAULT_CLI));
    setSelectedEffort(saved.aiEffort ?? "");
    setSelectedFast(saved.aiFast ?? false);
    setSelectedAccount(null);
    let cancelled = false;
    checkAICLIs(scope)
      .then((a) => {
        if (cancelled) return;
        const avail = aiAvailability(a);
        setAiCLIs(avail);
        const s = getSettings();
        const pick = resolveAIPick(s.aiCli, s.aiModel, avail);
        if (pick) {
          setSelectedCLI(pick.cli);
          setSelectedModel(pick.model);
          setSelectedEffort(clampEffort(pick.cli, pick.model, s.aiEffort ?? ""));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active, scope]);

  const selectAI = useCallback(
    (cli: AICLI, model: string) => {
      setSelectedCLI(cli);
      setSelectedModel(model);
      const effort = clampEffort(cli, model, selectedEffort);
      setSelectedEffort(effort);
      saveSettings({ aiCli: cli, aiModel: model, aiEffort: effort });
    },
    [selectedEffort],
  );

  const selectEffort = useCallback((cli: AICLI, effort: string) => {
    setSelectedCLI(cli);
    setSelectedEffort(effort);
    saveSettings({ aiCli: cli, aiEffort: effort });
  }, []);

  const selectFast = useCallback((cli: AICLI, fast: boolean) => {
    setSelectedCLI(cli);
    setSelectedFast(fast);
    saveSettings({ aiCli: cli, aiFast: fast });
  }, []);

  return {
    aiCLIs,
    anyAvailable: AI_CLI_OPTIONS.some((o) => aiCLIs[o.value]),
    selectedCLI,
    selectedModel,
    selectedEffort,
    selectedFast,
    cliLabel: aiPickLabel(selectedCLI, selectedModel),
    selectedAccount,
    selectAI,
    selectEffort,
    selectFast,
    selectAccount: setSelectedAccount,
  };
}
