import { useMemo } from "react";
import type { CopyTargetOption } from "../components/CopyMacSelect";
import { MACHINE } from "../machineWords";
import { isPeerName, peerSlugOf, stripMarker } from "../peer/markers";
import { usePeerState } from "../peer/usePeerState";
import type { ProjectInfo } from "../types";

// Every place a project already exists: here, and on connected computers with one
// of the same name. A copy targeted at another computer is created there by
// duplicating that computer's own project; no files ever move between them.
export function useCopyTargets(sourceName: string, projects: ProjectInfo[]): CopyTargetOption[] {
  const { state: peerState } = usePeerState();
  const rawName = stripMarker(sourceName);
  return useMemo(() => {
    if (!sourceName) return [];
    const out: CopyTargetOption[] = [];
    if (projects.some((p) => !isPeerName(p.name) && p.name === rawName)) {
      out.push({ name: rawName, label: MACHINE.ThisMachine });
    }
    for (const peer of peerState.peers) {
      if (!peer.connected) continue;
      const match = projects.find((p) => peerSlugOf(p.name) === peer.slug && stripMarker(p.name) === rawName);
      if (match) out.push({ name: match.name, label: peer.alias || peer.host });
    }
    if (!out.some((t) => t.name === sourceName)) {
      const slug = peerSlugOf(sourceName);
      const peer = peerState.peers.find((p) => p.slug === slug);
      out.unshift({
        name: sourceName,
        label: slug ? peer?.alias || peer?.host || `Connected ${MACHINE.noun}` : MACHINE.ThisMachine,
      });
    }
    return out;
  }, [projects, peerState.peers, sourceName, rawName]);
}
