import { useCallback, useEffect, useState } from "react";
import { aiAvailability, checkAICLIs } from "../hooks/useAIPicker";
import { getSettings } from "../store/settings";
import { aiDefaultModel, aiEffectiveEffort, resolveAIPick, type AICLI } from "../types";
import { nextPick, type AgentPick } from "./supportPick";

export interface SupportAgent extends AgentPick {
  /** Which agents are installed on this computer; null until checked. */
  installed: Record<string, boolean> | null;
  /** The user's own default from Settings › Agents. */
  saved: AgentPick;
  pick: (want: Partial<AgentPick>) => void;
}

function savedPick(): AgentPick {
  const s = getSettings();
  const cli = (s.aiCli as AICLI) || "claude";
  const model = s.aiModel ?? aiDefaultModel(cli);
  return { cli, model, effort: aiEffectiveEffort(cli, model, s.aiEffort ?? "") };
}

// The agent the support chat starts: the user's default agent, model and level
// from Settings › Agents, or the first installed one when that isn't here. A
// pick made in the support window is its own and never changes the saved default.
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
        const own = savedPick();
        const resolved = resolveAIPick(own.cli, own.model, avail);
        if (resolved) setCurrent(nextPick(own, resolved, own));
      })
      .catch(() => {
        if (!cancelled) setInstalled({});
      });
    return () => {
      cancelled = true;
    };
  }, [active]);

  const saved = savedPick();
  const pick = useCallback((want: Partial<AgentPick>) => setCurrent((now) => nextPick(now, want, savedPick())), []);

  return { ...current, installed, saved, pick };
}
