import { create } from "zustand";
import type { AgentSessionRef } from "../agentSession";
import { notePromptSent } from "../conversation/pending";

// Every terminal tab this window has mounted, and how to put a prompt into one.
//
// A composer submits to the terminal it sits under through the pane tree it
// belongs to. Sending a prompt to ANOTHER tab — in this project or a different
// one — has no such path: the target lives in a sibling view with its own handle
// map. Each mounted project publishes its tabs and its submit here instead, so a
// send crosses projects without either side reaching into the other.
//
// A project stays mounted once visited (App keeps it alive off-screen), so every
// tab it holds is listed whether or not it is the one on screen. A project this
// window never opened publishes nothing — which is exactly the set a picker must
// not offer: its terminals have no live pty ids yet.

export interface TerminalTargetInfo {
  id: string;
  label: string;
  emoji: string;
  // The accent of the action that launched it, on its icon.
  color?: string;
  // Stable per-terminal id a moved draft is parked under, so it survives a
  // restart that hands the tab a new pty id.
  historyKey: string;
  // The agent CLI it runs ("claude", "codex"…); empty or absent for a shell.
  agent?: string;
  pinned?: boolean;
  // Its agent was quit and the tab is a plain shell now.
  ended?: boolean;
  // The lpm-memory session its agent keeps, once that has a name.
  memory?: string;
  // Its agent has told lpm what it is doing, so with no status it is idle.
  reports?: boolean;
  // The conversation its Chat view reads, where that's readable from here.
  chat?: AgentSessionRef | null;
}

interface TerminalTargetsState {
  byProject: Record<string, TerminalTargetInfo[]>;
  setProjectTargets: (project: string, targets: TerminalTargetInfo[]) => void;
  clearProject: (project: string) => void;
}

export const useTerminalTargets = create<TerminalTargetsState>((set) => ({
  byProject: {},

  setProjectTargets: (project, targets) =>
    set((s) => {
      const prev = s.byProject[project];
      if (prev && sameTargets(prev, targets)) return s;
      return { byProject: { ...s.byProject, [project]: targets } };
    }),

  clearProject: (project) =>
    set((s) => {
      if (!(project in s.byProject)) return s;
      const { [project]: _gone, ...byProject } = s.byProject;
      return { byProject };
    }),
}));

export function terminalTarget(terminalId: string): TerminalTargetInfo | null {
  for (const targets of Object.values(useTerminalTargets.getState().byProject)) {
    const target = targets.find((t) => t.id === terminalId);
    if (target) return target;
  }
  return null;
}

/** The project whose mounted view holds `terminalId`. */
export function targetProject(terminalId: string): string | null {
  const found = Object.entries(useTerminalTargets.getState().byProject).find(([, targets]) =>
    targets.some((t) => t.id === terminalId),
  );
  return found?.[0] ?? null;
}

/** The tabs a prompt can go to an agent in: those with one still running. */
export function agentTargets(targets: readonly TerminalTargetInfo[] | undefined): TerminalTargetInfo[] {
  return (targets ?? []).filter((t) => !!t.agent && !t.ended);
}

function sameTargets(a: TerminalTargetInfo[], b: TerminalTargetInfo[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (t, i) =>
        t.id === b[i].id &&
        t.label === b[i].label &&
        t.emoji === b[i].emoji &&
        t.color === b[i].color &&
        t.historyKey === b[i].historyKey &&
        t.agent === b[i].agent &&
        t.pinned === b[i].pinned &&
        t.ended === b[i].ended &&
        t.memory === b[i].memory &&
        t.reports === b[i].reports &&
        sameChat(t.chat, b[i].chat),
    )
  );
}

function sameChat(a: AgentSessionRef | null | undefined, b: AgentSessionRef | null | undefined): boolean {
  return a?.provider === b?.provider && a?.sessionId === b?.sessionId && a?.forkedFrom === b?.forkedFrom;
}

// Kept out of the store: a submit isn't render state, and it must stay reachable
// from a plain call site (the picker's confirm) without a hook. A submitter
// answers undefined for a terminal that isn't one of its view's tabs.
type SubmitToTerminal = (terminalId: string, input: string | string[], now?: boolean) => boolean | undefined;
const submitters = new Map<string, SubmitToTerminal>();

export function registerProjectSubmit(project: string, submit: SubmitToTerminal | null): void {
  if (submit) submitters.set(project, submit);
  else submitters.delete(project);
}

// Any terminal drawn on screen, by its id: how a terminal no project view holds,
// such as the support chat's agent, takes a prompt. InteractivePane provides it.
let deliverToPane: SubmitToTerminal = () => undefined;

export function provideDeliverToPane(deliver: SubmitToTerminal): void {
  deliverToPane = deliver;
}

/** Types a prompt the chat already shows as sent into its agent once more. */
export const typeAgain = (terminalId: string, input: string | string[]): boolean =>
  deliverToPane(terminalId, input) ?? false;

// True once the prompt is on its way. False means nothing was written — the tab
// closed, its session died, or a prior send is still delivering — and the caller
// must keep the prompt rather than clear it.
export function sendToTerminal(
  project: string,
  terminalId: string,
  input: string | string[],
  now?: boolean,
): boolean {
  const viewed = submitters.get(project)?.(terminalId, input, now);
  if (viewed !== undefined) return viewed;
  if (!deliverToPane(terminalId, input, now)) return false;
  notePromptSent(terminalId, input);
  return true;
}
