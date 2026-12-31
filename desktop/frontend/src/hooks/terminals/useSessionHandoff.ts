import { useCallback, type RefObject } from "react";
import { HandoffSend, HandoffTake, StopTerminal } from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import { MACHINE } from "../../machineWords";
import { IS_MIRROR_WINDOW } from "../../mirror";
import { toast } from "../../notifications/toast";
import { findTerminalLocation, terminalDisplayLabel, type PaneNode } from "../../paneTree";
import { isPeerName } from "../../peer/markers";
import { handoffSourceOf } from "../../agentHandoff";
import { displayNameForProjectName } from "../../components/ProjectNameDisplay";
import {
  blockedByWork,
  freshAgentCommand,
  handoffPhaseText,
  handoffSessionOf,
  movedSessionPrompt,
  type HandoffPhase,
  type HandoffTarget,
} from "../../sessionHandoff";
import { useAppStore } from "../../store/app";
import { midSentence } from "../../workSharing";
import { errorText } from "../useJobCommands";
import { terminalTabOf } from "./replaceTabTerminal";
import { CONTINUE_PROMPT } from "./useClaudeAccountSwitch";

interface HandoffProgress {
  terminalId: string;
  phase: HandoffPhase;
  done: number;
  total: number;
}

interface UseSessionHandoffProps {
  projectName: string;
  treeRef: RefObject<PaneNode | null>;
  closeTerminal: (paneId: string, tabIdx: number, opts?: { stop?: boolean; force?: boolean }) => void;
  // Brings the conversation back where it was when it couldn't move.
  restartTerminal: (terminalId: string) => Promise<void>;
  forward: (kind: string, ...args: unknown[]) => void;
}

// Continue an agent tab's session on another computer: its work, committed or
// not, and its conversation go to the same project there, a tab continues it
// there, and this one closes. A Claude conversation resumes as it was; a Codex
// or OpenCode one goes as its session memory, which a new tab of the same agent
// starts from. From a paired computer's project the same move brings the
// session to this one. A session that couldn't move resumes where it was.
// Resolves true once it moved.
export function useSessionHandoff({
  projectName,
  treeRef,
  closeTerminal,
  restartTerminal,
  forward,
}: UseSessionHandoffProps) {
  return useCallback(
    async (terminalId: string, target: HandoffTarget): Promise<boolean> => {
      if (IS_MIRROR_WINDOW) {
        forward("continueSessionOn", terminalId, target);
        return false;
      }
      const tab = terminalTabOf(treeRef.current, terminalId)?.tab;
      const session = tab ? handoffSessionOf(tab) : null;
      const { project, root, slug } = target;
      if (!tab || !session || !project || !root) return false;
      const source = handoffSourceOf(tab);
      const byMemory = session.byMemory
        ? {
            provider: session.provider,
            title: source?.title ?? null,
            session: source?.session ?? null,
            reason: `Moved to ${target.label}`,
          }
        : undefined;

      const taking = isPeerName(projectName);
      const name = terminalDisplayLabel(tab);
      const to = midSentence(target.label);
      const moving = `Moving ${name} to ${to}`;
      // One message per conversation, so a move that works takes down the failure
      // of an earlier try.
      const id = toast.loading(moving, { id: `handoff-${session.sessionId}` });
      const stopListening = EventsOn("handoff-progress", (p: HandoffProgress) => {
        if (p.terminalId !== terminalId) return;
        toast.loading(moving, { id, description: handoffPhaseText(p.phase, p.done, p.total) });
      });
      try {
        const { error, branch, carriesOn, memory } = await (taking
          ? HandoffTake(project, terminalId, session.sessionId, slug, root, byMemory)
          : HandoffSend(projectName, terminalId, session.sessionId, slug, root, byMemory));
        if (error !== undefined) {
          await restartTerminal(terminalId).catch(() => {});
          throw new Error(error);
        }
        const store = useAppStore.getState();
        const look = { label: tab.label, emoji: tab.emoji, color: tab.color };
        if (memory) {
          const command = freshAgentCommand(tab, session);
          store.queueSpawnTask(project, {
            kind: "fork",
            command,
            prompt: movedSessionPrompt(session.provider, memory),
            startCmd: command,
            actionName: tab.actionName,
            memory: { session: memory.name },
            ...look,
          });
        } else if (tab.resumeCmd) {
          store.queueSpawnTask(project, {
            kind: "fork",
            command: tab.resumeCmd,
            prompt: carriesOn ? CONTINUE_PROMPT : undefined,
            startCmd: tab.startCmd,
            resumeCmd: tab.resumeCmd,
            ...look,
          });
        }
        // The other computer kept the stopped tab in case the move failed.
        if (taking) StopTerminal(terminalId).catch(() => {});
        const at = treeRef.current ? findTerminalLocation(treeRef.current, terminalId) : null;
        if (at) closeTerminal(at.paneId, at.tabIdx, { stop: false, force: true });
        store.selectProject(project);
        toast.success(`${name} continues on ${to}`, {
          id,
          description: taking ? `On ${branch}` : `On ${branch}. ${MACHINE.ThisMachine} can sleep`,
        });
        return true;
      } catch (err) {
        const { projects, openProjectDetailView } = useAppStore.getState();
        const where = displayNameForProjectName(project, projects);
        const blocked = blockedByWork(errorText(err), where, to);
        toast.error(`Couldn't move ${name} to ${to}`, {
          id,
          description: blocked ?? errorText(err),
          action: blocked
            ? {
                label: `Open ${where} ${taking ? "here" : "there"}`,
                onClick: () => openProjectDetailView(project, "changes"),
              }
            : undefined,
        });
        return false;
      } finally {
        stopListening();
      }
    },
    [projectName, treeRef, closeTerminal, restartTerminal, forward],
  );
}
