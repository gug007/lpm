import { useCallback, type RefObject } from "react";
import { toast } from "../../notifications/toast";
import { MovePaneStatus, StopTerminal, TerminalExists, TerminalTabOp } from "../../../bridge/commands";
import { agentRelaunchCmd } from "../../agentRelaunch";
import { accountSessionId } from "../../agentSession";
import { isPeerName } from "../../peer/markers";
import { tabOpRefusal } from "../../peer/tabOpRefusal";
import { type PaneNode } from "../../paneTree";
import { startTabTerminal } from "./persistedTree";
import { replaceTabTerminal, terminalTabOf } from "./replaceTabTerminal";

interface UseTerminalRestartProps {
  projectName: string;
  treeRef: RefObject<PaneNode | null>;
  applyTree: (next: PaneNode | null, focus?: string | null) => void;
  scheduleCmdInject: (id: string, cmd: string, prompt?: string | string[]) => void;
}

// Run a terminal whose process has ended again in its own tab: a fresh shell
// that resumes the tab's agent session, or runs the command it was opened with.
// A tab on a paired machine is restarted there, in the tab tree it keeps, and
// comes back here with its next listing. One still running is left alone: a
// phone or another Mac can ask after it came back, and swapping it out would
// leave it running with no tab. Unless `runningAgent` names the agent in it: that
// one is stopped, and its chat goes on in the tab.
export function useTerminalRestart({
  projectName,
  treeRef,
  applyTree,
  scheduleCmdInject,
}: UseTerminalRestartProps) {
  return useCallback(
    async (oldId: string, runningAgent?: string) => {
      const running = await TerminalExists(oldId).catch(() => false);
      if (running && !runningAgent) return;
      if (isPeerName(oldId)) {
        if (running) await StopTerminal(oldId).catch(() => {});
        await TerminalTabOp(projectName, "restart", oldId, null, null, null).catch((err) =>
          toast.error(`Couldn't restart the terminal: ${tabOpRefusal(err, "restart its terminals")}`),
        );
        return;
      }
      const tab = terminalTabOf(treeRef.current, oldId)?.tab;
      if (!tab) return;
      const cmd = tab.resumeCmd ?? tab.startCmd ?? runningAgent;
      // A conversation comes back on the account holding it, which may not be
      // the one the project's new sessions use.
      const sessionId = accountSessionId(cmd);
      let newId: string | null;
      try {
        newId = await replaceTabTerminal({ treeRef, applyTree }, oldId, () =>
          startTabTerminal(projectName, tab, sessionId),
        );
      } catch (err) {
        toast.error(`Couldn't restart the terminal: ${err}`);
        return;
      }
      // The tab's agent and its finish stay with the tab, under its new terminal.
      if (newId) await MovePaneStatus(projectName, oldId, newId).catch(() => {});
      // Last, so its final output and its exit never show in the tab.
      if (newId && running) await StopTerminal(oldId).catch(() => {});
      const run = newId ? await agentRelaunchCmd(projectName, cmd, tab.startCmd) : undefined;
      if (newId && run) scheduleCmdInject(newId, run);
    },
    [projectName, treeRef, applyTree, scheduleCmdInject],
  );
}
