import type { AgentSessionRef } from "../agentSession";
import { agentSessionOf } from "../agentSession";
import { forkedFromOf } from "../forkSession";
import type { KeyboardShortcut } from "../hooks/useKeyboardShortcut";
import { chordLabel } from "../keys";
import { isTerminalTab, type TerminalInstance } from "../paneTree";
import { peerSlugOf } from "../peer/markers";
import { useSettingsStore, type AgentTabView } from "../store/settings";

export const AGENT_TAB_VIEW_CHORD: KeyboardShortcut = {
  key: "y",
  meta: true,
  shift: true,
  alt: false,
  cmdOnly: true,
};

export const agentTabViewChordLabel = () => chordLabel(AGENT_TAB_VIEW_CHORD);

export function useAgentTabView(): AgentTabView {
  return useSettingsStore((s) => s.agentTabView ?? "terminal");
}

export function setAgentTabView(view: AgentTabView): void {
  void useSettingsStore.getState().update({ agentTabView: view });
}

export function toggleAgentTabView(): void {
  const view = useSettingsStore.getState().agentTabView ?? "terminal";
  setAgentTabView(view === "conversation" ? "terminal" : "conversation");
}

// The Claude Code or Codex conversation a tab can show in place of its
// terminal: one whose transcript is readable, here or on the connected computer
// the project is on.
export function conversationSessionOf(
  tab: TerminalInstance | null | undefined,
  projectName: string,
  readable: boolean,
): AgentSessionRef | null {
  if (!tab || !readable || !isTerminalTab(tab)) return null;
  if (peerSlugOf(tab.id) !== peerSlugOf(projectName)) return null;
  return agentSessionOf(tab);
}

// The conversation the tab's Chat view reads, fork included, for a view of it
// away from the tab.
export function tabChatOf(
  tab: TerminalInstance | null | undefined,
  projectName: string,
  readable: boolean,
): AgentSessionRef | null {
  const session = conversationSessionOf(tab, projectName, readable);
  if (!session) return null;
  const { provider, sessionId } = session;
  const forkedFrom = forkedFromOf(tab?.startCmd, sessionId);
  return forkedFrom ? { provider, sessionId, forkedFrom } : { provider, sessionId };
}
