import { useCallback, useEffect, useMemo, useRef } from "react";
import type { WorkingActivity } from "../../conversation/activity";
import { findAgent, hasChat, trayAgents, trayMainStep, type TrayAgent } from "../../conversation/agentsTray";
import type { ConversationItem } from "../../conversation/types";
import { setOpenAgent, setTrayFolded, useOpenAgent, useTrayFolded, type OpenAgent } from "../../store/agentTray";
import { focusComposer } from "../../store/composerDrafts";

export interface AgentTray {
  agents: TrayAgent[];
  /** The same agents, by call. */
  listed: ReadonlySet<string>;
  /** The agent whose own chat shows in place of main's. */
  open: TrayAgent | null;
  folded: boolean;
  /** What main, Claude itself, is at: "Waiting on 3 agents". */
  mainStep: string;
  /** Opens agent `id` from a click, so the composer takes the keys: a message
   *  for the agent, or Esc back, as the button clicked goes with main's list.
   *  The one already open goes back to main. */
  openAgent: (id: string) => void;
  close: () => void;
  onFold: (folded: boolean) => void;
}

const opening = (agent: TrayAgent): OpenAgent => ({ id: agent.id, name: agent.name, working: agent.state === "working" });

// A tab's list of the agents Claude sent off, the one open, and what main,
// Claude itself, is at while they work.
export function useAgentTray(
  terminalId: string,
  items: ConversationItem[],
  live: boolean,
  /** Claude is at work itself, and on what when a step says. */
  busy: boolean,
  activity: WorkingActivity | null,
): AgentTray {
  const agents = useMemo(() => trayAgents(items, live), [items, live]);
  const listed = useMemo(() => new Set(agents.map((agent) => agent.id)), [agents]);
  const opened = useOpenAgent(terminalId)?.id;
  const folded = useTrayFolded(terminalId);
  const open = useMemo(() => (opened ? findAgent(items, opened, live) : null), [opened, items, live]);
  // The composer reads the agent open from the store: its name and whether a
  // message can still reach it. One whose call is gone closes.
  useEffect(() => {
    if (opened) setOpenAgent(terminalId, open && opening(open));
  }, [terminalId, opened, open]);
  useEffect(() => () => setOpenAgent(terminalId, null), [terminalId]);

  // Steady across polls, so the rows the chat hands it to don't draw again.
  const read = useRef({ items, live, opened });
  useEffect(() => {
    read.current = { items, live, opened };
  }, [items, live, opened]);
  const openAgent = useCallback(
    (id: string) => {
      const agent = id === read.current.opened ? null : findAgent(read.current.items, id, read.current.live);
      if (agent && !hasChat(agent.item)) return;
      setOpenAgent(terminalId, agent && opening(agent));
      focusComposer(terminalId);
    },
    [terminalId],
  );
  const close = useCallback(() => setOpenAgent(terminalId, null), [terminalId]);
  const onFold = useCallback((fold: boolean) => setTrayFolded(terminalId, fold), [terminalId]);
  const mainStep = trayMainStep(agents, busy, activity);
  return { agents, listed, open, folded, mainStep, openAgent, close, onFold };
}
