import { useCallback, useRef } from "react";
import { ClaudeLimitStop, WriteHandoffMemory } from "../../../bridge/commands";
import { agentName, handoffPrompt, handoffSourceOf, type SavedHandoff } from "../../agentHandoff";
import { limitStopHeadline, type LimitStop } from "../../claudeLimitStop";
import { loadNewTabMemory } from "../../newTabPick";
import { toast } from "../../notifications/toast";
import type { PaneNode } from "../../paneTree";
import { agentTabCommand } from "../../remoteAgentTabs";
import { dropContinueAtReset } from "../../sendLater/limitContinue";
import type { ActionInfo, AICLI } from "../../types";
import { terminalTabOf } from "./replaceTabTerminal";
import type { StartedTab, TerminalStartOpts } from "./types";

interface UseContinueInAgentProps {
  projectName: string;
  tree: PaneNode | null;
  actions: ActionInfo[] | undefined;
  createTerminalWithCmd: (label: string, cmd: string, opts?: TerminalStartOpts) => Promise<StartedTab | undefined>;
}

// Saves a tab's conversation to session memory and opens `agent` beside it,
// asked to continue from there. The original tab is left as it is.
export function useContinueInAgent({ projectName, tree, actions, createTerminalWithCmd }: UseContinueInAgentProps) {
  const treeRef = useRef(tree);
  treeRef.current = tree;

  return useCallback(
    async (termId: string, agent: AICLI) => {
      const at = terminalTabOf(treeRef.current, termId);
      const source = at && handoffSourceOf(at.tab);
      if (!at || !source) return;
      const stop: LimitStop | null =
        source.provider === "claude" ? await ClaudeLimitStop(termId).catch(() => null) : null;
      let saved: SavedHandoff;
      try {
        saved = await WriteHandoffMemory(
          projectName,
          source.provider,
          source.sessionId,
          agent,
          source.title ?? null,
          source.session ?? null,
          stop ? limitStopHeadline(stop) : null,
        );
      } catch (err) {
        toast.error(`Couldn't hand this conversation to ${agentName(agent)}: ${String(err)}`);
        return;
      }
      const pick = loadNewTabMemory()[agent];
      const launch = agentTabCommand(actions ?? [], {
        agent,
        model: pick?.model,
        effort: pick?.effort,
        prompt: handoffPrompt(agent, source.provider, saved),
      });
      if (!launch) return;
      const opened = await createTerminalWithCmd(launch.label, launch.cmd, {
        ...launch.opts,
        paneId: at.paneId,
        memory: { session: saved.name },
      });
      if (opened) dropContinueAtReset(projectName, at.tab.historyKey ?? termId);
      toast.success(`Saved to memory as “${saved.name}” and opened ${agentName(agent)}`);
    },
    [projectName, actions, createTerminalWithCmd],
  );
}
