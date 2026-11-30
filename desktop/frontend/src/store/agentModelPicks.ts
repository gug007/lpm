import { create } from "zustand";
import { EMPTY_PICK, type ModelPick } from "../agentModelSwitch";

// The model/effort lpm last saw a terminal's agent running, keyed by terminal id.
// It lives outside the composer because the composer is keyed by terminal and
// remounts on every switch, which would otherwise forget the reading each time
// you look at another tab. Session-scoped on purpose: a restarted agent reads
// its own config, so a pick remembered across app restarts would be a guess.
interface AgentModelPickStore {
  byTerminal: Record<string, ModelPick>;
  // When the evidence behind each terminal's level and model was true — not
  // when it was written here. A reading taken off the pane is stamped now; one
  // the session reported is stamped with when it said so, so the two can be
  // ordered and the older one can't talk the newer one down.
  effortAt: Record<string, number>;
  modelAt: Record<string, number>;
  // The full name of the model a session reported ("Fable 5.2"), with the pick
  // value it belongs to: a pick names the family alone.
  names: Record<string, ModelName>;
  setPick: (terminalId: string, pick: ModelPick, at: PickStamps) => void;
  setName: (terminalId: string, name: ModelName) => void;
}

interface ModelName {
  model: string;
  name: string;
}

interface PickStamps {
  model: number;
  effort: number;
}

function samePick(a: ModelPick | undefined, b: ModelPick): boolean {
  return a !== undefined && a.model === b.model && a.effort === b.effort;
}

export const useAgentModelPicks = create<AgentModelPickStore>((set) => ({
  byTerminal: {},
  effortAt: {},
  modelAt: {},
  names: {},
  setPick: (terminalId, pick, at) =>
    set((s) => {
      const effortAt = pick.effort ? { ...s.effortAt, [terminalId]: at.effort } : s.effortAt;
      const modelAt = pick.model ? { ...s.modelAt, [terminalId]: at.model } : s.modelAt;
      return samePick(s.byTerminal[terminalId], pick)
        ? { effortAt, modelAt }
        : { byTerminal: { ...s.byTerminal, [terminalId]: pick }, effortAt, modelAt };
    }),
  setName: (terminalId, name) =>
    set((s) => {
      const prev = s.names[terminalId];
      if (prev && prev.model === name.model && prev.name === name.name) return s;
      return { names: { ...s.names, [terminalId]: name } };
    }),
}));

export function agentModelPick(terminalId: string): ModelPick {
  return useAgentModelPicks.getState().byTerminal[terminalId] ?? EMPTY_PICK;
}

/** When what lpm believes about this terminal's level was actually true, in
 *  epoch millis — 0 when the level was never established. */
export function agentModelEffortAt(terminalId: string): number {
  return useAgentModelPicks.getState().effortAt[terminalId] ?? 0;
}

export function agentModelModelAt(terminalId: string): number {
  return useAgentModelPicks.getState().modelAt[terminalId] ?? 0;
}

/** Replace both halves outright. The one way to *clear* a half — merging can
 *  only ever add, since an empty half reads as "no news". */
export function setAgentModelPick(terminalId: string, pick: ModelPick, at = Date.now()): void {
  useAgentModelPicks.getState().setPick(terminalId, pick, { model: at, effort: at });
}

/** Record only the halves this reading actually established, keeping whatever
 *  was known about the other. A pick sets one half at a time, and a readback can
 *  name a model without naming its level — neither is evidence about the half it
 *  says nothing about. */
export function mergeAgentModelPick(
  terminalId: string,
  pick: Partial<ModelPick>,
  at = Date.now(),
): void {
  const prev = agentModelPick(terminalId);
  useAgentModelPicks.getState().setPick(
    terminalId,
    {
      model: pick.model || prev.model,
      effort: pick.effort || prev.effort,
    },
    {
      model: pick.model ? at : agentModelModelAt(terminalId),
      effort: pick.effort ? at : agentModelEffortAt(terminalId),
    },
  );
}

export function setAgentModelName(terminalId: string, model: string, name: string): void {
  if (model && name) useAgentModelPicks.getState().setName(terminalId, { model, name });
}

function nameIn(names: Record<string, ModelName>, terminalId: string, model: string): string {
  const known = names[terminalId];
  return known && model && known.model === model ? known.name : "";
}

/** The full name of the model this terminal runs, while its pick is still the
 *  model that name was reported for — "" once the pick moves to another. */
export function agentModelName(terminalId: string, model: string): string {
  return nameIn(useAgentModelPicks.getState().names, terminalId, model);
}

export function useAgentModelName(terminalId: string, model: string): string {
  return useAgentModelPicks((s) => nameIn(s.names, terminalId, model));
}
