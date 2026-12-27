import { agentSessionOf, resumableSessionRefOf, type AgentSessionRef } from "./agentSession";
import { isClaudeTab } from "./claudeTab";
import { forkMarksKey, forkMarksOf, type ForkMark } from "./conversation/forkMarks";
import { canForkSession, forkedFromOf } from "./forkSession";
import { followsAgentTitle, terminalDisplayLabel, type TerminalInstance } from "./paneTree";
import { peerSlugOf } from "./peer/markers";
import type { ClaudeSwitch } from "./store/claudeSwitches";
import { tabAgent } from "./tabAgent";

// One terminal tab as phones and paired Macs see it. `cli` is the agent it runs
// (tabAgent.ts; empty for plain shells), and `agentEnded` that it has quit, back
// to the tab's shell. `action` is the project action that opened it, if one did,
// for the phone's Run in duplicates to run in the copies. `agentSession` is the conversation
// whose transcript the phone's copy key reads, so only for tabs whose
// transcripts are on this Mac; a Claude fork that saved nothing yet also names
// the session it branched from, whose conversation it holds until then. `resumable` is the session id of the past
// conversation the tab holds, for any agent Resume session lists, so the
// phone's list opens that tab instead of a second agent. The `can*` flags gate the phone's tab menu the
// way the desktop's own tab menu is gated. While the tab moves to another
// Claude account, `switchingTo` names it and `switchedFrom` is the terminal the
// tab ran before. `forks` are where its chat and its forks part, for the
// phone's chat to mark as the desktop's does.
export interface RemoteTab {
  id: string;
  label: string;
  cli: string;
  agentEnded: boolean;
  action: string;
  pinned: boolean;
  emoji: string;
  historyKey: string;
  agentSession: AgentSessionRef | null;
  resumable: string | null;
  canFork: boolean;
  canForkCopy: boolean;
  canContinueIn: boolean;
  canTitle: boolean;
  canSwitchAccount: boolean;
  closesWhenDone: boolean;
  switchingTo: string | null;
  switchedFrom: string | null;
  forks: ForkMark[];
  /** On a fork: its number among the forks of its conversation. */
  fork: number | null;
}

export function remoteTabOf(
  t: TerminalInstance,
  {
    localSessions,
    sessionsReachable,
    label,
    move,
    tabs = [],
    fork,
  }: {
    localSessions: boolean;
    sessionsReachable: boolean;
    label?: string;
    move?: ClaudeSwitch;
    /** The project's other tabs, which its forks are among. */
    tabs?: TerminalInstance[];
    fork?: number;
  },
): RemoteTab {
  const canFork = canForkSession(t.resumeCmd);
  const local = localSessions && peerSlugOf(t.id) === null;
  const session = agentSessionOf(t);
  const forkedFrom = forkedFromOf(t.startCmd, session?.sessionId);
  return {
    id: t.id,
    // The strip's name, which a running command can stand in for.
    label: label ?? terminalDisplayLabel(t),
    cli: tabAgent(t) ?? "",
    agentEnded: t.agentEnded === true,
    action: t.actionName ?? "",
    pinned: t.pinned === true,
    emoji: t.emoji ?? "",
    // Same fallback the composer uses: an older persisted tree can carry a tab
    // that predates history keys.
    historyKey: t.historyKey ?? t.id,
    agentSession: local && session ? (forkedFrom ? { ...session, forkedFrom } : session) : null,
    resumable: (local && (session ?? resumableSessionRefOf(t.resumeCmd))?.sessionId) || null,
    canFork,
    canForkCopy: canFork && sessionsReachable,
    canContinueIn: sessionsReachable && session !== null,
    canTitle: !followsAgentTitle(t) && !!session,
    canSwitchAccount: local && isClaudeTab(t),
    closesWhenDone: t.closeWhenDone !== undefined,
    switchingTo: move?.to ?? null,
    switchedFrom: move && move.from !== t.id ? move.from : null,
    forks: forkMarksOf(t, tabs),
    fork: fork ?? null,
  };
}

export function sameRemoteTabs(a: RemoteTab[], b: RemoteTab[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (p, i) =>
        p.id === b[i].id &&
        p.label === b[i].label &&
        p.cli === b[i].cli &&
        p.agentEnded === b[i].agentEnded &&
        p.action === b[i].action &&
        p.pinned === b[i].pinned &&
        p.emoji === b[i].emoji &&
        p.historyKey === b[i].historyKey &&
        p.agentSession?.provider === b[i].agentSession?.provider &&
        p.agentSession?.sessionId === b[i].agentSession?.sessionId &&
        p.agentSession?.forkedFrom === b[i].agentSession?.forkedFrom &&
        p.resumable === b[i].resumable &&
        p.canFork === b[i].canFork &&
        p.canForkCopy === b[i].canForkCopy &&
        p.canContinueIn === b[i].canContinueIn &&
        p.canTitle === b[i].canTitle &&
        p.canSwitchAccount === b[i].canSwitchAccount &&
        p.closesWhenDone === b[i].closesWhenDone &&
        p.switchingTo === b[i].switchingTo &&
        p.switchedFrom === b[i].switchedFrom &&
        p.fork === b[i].fork &&
        forkMarksKey(p.forks) === forkMarksKey(b[i].forks),
    )
  );
}
