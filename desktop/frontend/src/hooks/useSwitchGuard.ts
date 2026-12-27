import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { busyAgentNames } from "../busyAgents";
import { useAppStore } from "../store/app";

export interface AskedSwitch {
  branch: string;
  agents: string[];
  run: () => void;
}

/** Holds a branch switch back for a question while an agent works in the
 *  project, since the files change under it. */
export function useSwitchGuard(projectName: string) {
  const agents = useAppStore(
    useShallow((s) => busyAgentNames(s.projects.find((p) => p.name === projectName)?.statusEntries)),
  );
  const [asked, setAsked] = useState<AskedSwitch | null>(null);
  const guard = (branch: string, run: () => void) => {
    if (agents.length > 0) setAsked({ branch, agents, run });
    else run();
  };
  return { agents, asked, guard, dismiss: () => setAsked(null) };
}
