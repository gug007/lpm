import { useCallback, useRef } from "react";
import { PeerState } from "../../../bridge/commands";
import { moveSettled, moveStarted, type MoveOutcome } from "../../agentMoves";
import { MACHINE } from "../../machineWords";
import type { PaneNode } from "../../paneTree";
import type { PeerStateShape } from "../../peer/usePeerState";
import { handoffHome, handoffSessionOf, handoffTargets, type HandoffTarget } from "../../sessionHandoff";
import { useAppStore } from "../../store/app";
import { terminalTabOf } from "./replaceTabTerminal";

// Where `projectName`'s session goes on the computer `slug`: that computer's
// twin of a project here, or for a paired computer's project, this one.
async function targetOn(projectName: string, slug: string, byMemory: boolean): Promise<HandoffTarget | null> {
  const { peers } = (await PeerState()) as PeerStateShape;
  const projects = useAppStore.getState().projects;
  const project = projects.find((p) => p.name === projectName);
  if (!project) return null;
  const home = handoffHome(project, projects, peers ?? [], byMemory);
  if (home) return home.slug === slug ? home : null;
  return handoffTargets(project, projects, peers ?? [], byMemory).find((t) => t.slug === slug) ?? null;
}

// A move asked for from outside the tab (agentMoves.ts): the tab's session to
// the paired computer `slug`, reported back to whoever asked.
export function useContinueOnRequest(
  tree: PaneNode | null,
  projectName: string,
  continueSessionOn: (terminalId: string, target: HandoffTarget) => Promise<boolean>,
) {
  const treeRef = useRef(tree);
  treeRef.current = tree;
  return useCallback(
    async (terminalId: string, slug: string) => {
      moveStarted(terminalId);
      const outcome = await (async (): Promise<MoveOutcome> => {
        const tab = terminalTabOf(treeRef.current, terminalId)?.tab;
        const session = tab ? handoffSessionOf(tab) : null;
        if (!tab || !session) return { moved: false, reason: "it has no saved conversation yet" };
        const target = await targetOn(projectName, slug, session.byMemory).catch(() => null);
        if (!target) return { moved: false, reason: `${MACHINE.otherMachine} isn't paired` };
        if (target.reason) return { moved: false, reason: target.reason };
        return { moved: await continueSessionOn(terminalId, target) };
      })();
      moveSettled(terminalId, outcome);
    },
    [projectName, continueSessionOn],
  );
}
