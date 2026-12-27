import { useMemo } from "react";
import { claimElsewhere, claimInProject, nextFreePort, type PortClaim } from "../../portClaims";
import { useAppStore } from "../../store/app";
import { useListeningPorts } from "../../store/listeningPorts";
import type { ServiceInfo } from "../../types";
import { displayNameForProjectName } from "../ProjectNameDisplay";

export interface TakenPort {
  claim: PortClaim;
  // What the sidebar calls the claim's project; empty for this one.
  projectLabel: string;
  next: number;
}

// Projects are often run one at a time on the same port, so the port a service
// already had is only held against its own project.
export function usePortClaim({
  projectName,
  services,
  port,
  savedPort,
}: {
  projectName: string;
  services: readonly ServiceInfo[];
  port: number;
  savedPort: number;
}): TakenPort | null {
  const projects = useAppStore((s) => s.projects);
  const listening = useListeningPorts((s) => s.overview?.ports);
  return useMemo(() => {
    if (port <= 0) return null;
    const scope = { projectName, services, projects };
    const claim = claimInProject(port, scope) ?? (port === savedPort ? null : claimElsewhere(port, scope));
    if (!claim) return null;
    return {
      claim,
      projectLabel: claim.project && displayNameForProjectName(claim.project, projects),
      next: nextFreePort(port, scope, listening),
    };
  }, [projectName, services, projects, listening, port, savedPort]);
}
