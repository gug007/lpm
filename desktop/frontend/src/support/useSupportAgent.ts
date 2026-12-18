import { useCallback, useEffect, useState } from "react";
import { aiAvailability, checkAICLIs } from "../hooks/useAIPicker";
import { getSettings } from "../store/settings";
import { aiDefaultModel, resolveAIPick, type AICLI } from "../types";

export interface AgentPick {
  cli: AICLI;
  model: string;
}

export interface SupportAgent extends AgentPick {
  /** Which agents are installed on this computer; null until checked. */
  installed: Record<string, boolean> | null;
  /** The user's own default from Settings › Agents. */
  saved: AgentPick;
  pick: (cli: AICLI, model?: string) => void;
}

function savedPick(): AgentPick {
  const s = getSettings();
  const cli = (s.aiCli as AICLI) || "claude";
  return { cli, model: s.aiModel ?? aiDefaultModel(cli) };
}

// The agent the support chat starts: the user's default agent and model from
// Settings › Agents, or the first installed one when that isn't here. A pick
// made in the support window is its own and never changes the saved default.
export function useSupportAgent(active: boolean): SupportAgent {
  const [installed, setInstalled] = useState<Record<string, boolean> | null>(null);
  const [current, setCurrent] = useState<AgentPick>(savedPick);

  useEffect(() => {
    if (!active) return;
    setCurrent(savedPick());
    let cancelled = false;
    checkAICLIs()
      .then((a) => {
        if (cancelled) return;
        const avail = aiAvailability(a);
        setInstalled(avail);
        const s = getSettings();
        const resolved = resolveAIPick(s.aiCli, s.aiModel, avail);
        if (resolved) setCurrent(resolved);
      })
      .catch(() => {
        if (!cancelled) setInstalled({});
      });
    return () => {
      cancelled = true;
    };
  }, [active]);

  const saved = savedPick();
  const pick = useCallback((cli: AICLI, model?: string) => {
    const own = savedPick();
    setCurrent({ cli, model: model ?? (cli === own.cli ? own.model : aiDefaultModel(cli)) });
  }, []);

  return { ...current, installed, saved, pick };
}
