import { create } from "zustand";
import { checkAICLIs } from "../hooks/useAIPicker";
import { machineOf } from "../peer/markers";

// An agent a computer doesn't have (agent_install.rs), with the command that
// installs it there; null when that takes npm, which it doesn't have either.
export interface MissingAgent {
  agent: string;
  install: string | null;
}

interface MissingAgentsState {
  // By computer: "" for this one, else the connected one's slug. Absent until it
  // has answered, and for one too old to say.
  byMachine: Record<string, MissingAgent[]>;
}

export const useMissingAgents = create<MissingAgentsState>(() => ({ byMachine: {} }));

export async function readMissingAgents(projectName: string): Promise<MissingAgent[] | null> {
  let missing: MissingAgent[] | undefined;
  try {
    missing = (await checkAICLIs(projectName))?.missing;
  } catch {
    return null;
  }
  if (!missing) return null;
  const key = machineOf(projectName);
  useMissingAgents.setState((s) => ({ byMachine: { ...s.byMachine, [key]: missing } }));
  return missing;
}
