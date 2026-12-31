import { useEffect, useMemo } from "react";
import { newTabBoxShown } from "../agentInstall";
import type { LaunchpadOption } from "../launchpadAgentActions";
import { runsBareAgent } from "../launchpadAgentActions";
import { MACHINE } from "../machineWords";
import { machineOf, peerSlugOf } from "../peer/markers";
import { peerNameNow } from "../peer/route";
import { useAppStore } from "../store/app";
import { readMissingAgents, useMissingAgents } from "../store/missingAgents";

export interface MissingLaunchAgent {
  agent: string;
  // The command that installs it, or null when that takes npm first.
  install: string | null;
  // Where it isn't: "this Mac", or the connected computer's name.
  where: string;
}

// The picked option's agent when the project's computer doesn't have it, so
// starting it could only fail. Read when a box opens and when the window comes
// back; an install lpm started is watched on its own (agentInstall.ts). A
// project on an SSH server runs its agents there, where nothing can be read.
export function useMissingAgent(projectName: string, option: LaunchpadOption | null): MissingLaunchAgent | null {
  const onServer = useAppStore((s) => s.projects.find((p) => p.name === projectName)?.isRemote ?? false);
  const missing = useMissingAgents((s) => s.byMachine[machineOf(projectName)]);

  useEffect(() => newTabBoxShown(projectName), [projectName]);

  useEffect(() => {
    if (onServer) return;
    const read = () => void readMissingAgents(projectName);
    read();
    window.addEventListener("focus", read);
    return () => window.removeEventListener("focus", read);
  }, [projectName, onServer]);

  return useMemo(() => {
    if (onServer || !option || !runsBareAgent(option)) return null;
    const found = missing?.find((m) => m.agent === option.agent);
    if (!found) return null;
    const slug = peerSlugOf(projectName);
    return { ...found, where: slug ? (peerNameNow(slug) ?? `that ${MACHINE.noun}`) : MACHINE.thisMachine };
  }, [onServer, option, missing, projectName]);
}
