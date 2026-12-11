import { useEffect, useRef, useState } from "react";
import { AgentConversationClose, AgentConversationPage, AgentConversationPoll } from "../../bridge/commands";
import type { AgentSessionRef } from "../agentSession";
import { toast } from "../notifications/toast";
import { applyFrame, EMPTY_LIST, prependPage, type ConversationList } from "./list";

// The cadence lpm Link's watch keeps while the agent works: it appends all the
// time, and only what it appended is read. A finished agent writes nothing until
// it's asked again.
const POLL_MS = 500;
const IDLE_MS = 2000;
const RETRY_MS = 2000;

export interface ConversationFeed {
  list: ConversationList;
  /**
   * Whether the agent was live when `list` was read. The status changes a
   * moment before what the agent wrote is read: a turn drawn as over or going
   * on by this changes with what it holds, in one frame.
   */
  live: boolean;
  loadingEarlier: boolean;
  loadEarlier: () => void;
}

interface FeedPace {
  /** The view is on screen; a hidden one keeps its list and stops asking. */
  active: boolean;
  /** The agent is at work or waiting on a question. */
  live: boolean;
  /** Nothing will change it until this does: read it once, then stop asking. */
  once?: boolean;
}

// One tab's conversation, read while the view shows it.
export function useConversationFeed(projectName: string, session: AgentSessionRef, pace: FeedPace): ConversationFeed {
  const [list, setList] = useState<ConversationList>(EMPTY_LIST);
  const [readLive, setReadLive] = useState(pace.live);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const paceRef = useRef(pace);
  paceRef.current = pace;
  const wake = useRef(() => {});
  // Read since `once` last turned on.
  const readOnce = useRef(false);
  const { provider, sessionId, forkedFrom, agent } = session;

  useEffect(() => {
    const watch = crypto.randomUUID();
    let stopped = false;
    let asking = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setList(EMPTY_LIST);
    readOnce.current = false;
    const tick = async () => {
      if (stopped || asking) return;
      clearTimeout(timer);
      asking = true;
      const { live, once } = paceRef.current;
      let wait = live ? POLL_MS : IDLE_MS;
      if (paceRef.current.active && !(once && readOnce.current) && document.visibilityState === "visible") {
        try {
          const frame = await AgentConversationPoll(watch, projectName, provider, sessionId, forkedFrom, agent);
          if (frame && !stopped) setList((current) => applyFrame(current, frame));
          if (once) readOnce.current = true;
        } catch (err) {
          if (!stopped) setList((current) => applyFrame(current, { ok: false, error: String(err) }));
          wait = RETRY_MS;
        }
        if (!stopped) setReadLive(live);
      }
      asking = false;
      // It changed while this read was out: read again now, not at the next tick.
      if (paceRef.current.live !== live) wait = 0;
      if (!stopped) timer = setTimeout(tick, wait);
    };
    wake.current = () => void tick();
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      AgentConversationClose(watch, projectName).catch(() => {});
    };
  }, [projectName, provider, sessionId, forkedFrom, agent]);

  // Shown again, or the agent just took a prompt: ask now, not at the next tick.
  useEffect(() => {
    readOnce.current = false;
    if (pace.active) wake.current();
  }, [pace.active, pace.live, pace.once]);

  const loadEarlier = () => {
    const first = list.items[0]?.id;
    if (!list.more || !first || loadingEarlier) return;
    setLoadingEarlier(true);
    AgentConversationPage(projectName, provider, sessionId, first, agent)
      .then((page) => setList((now) => prependPage(now, first, page)))
      .catch((err) => toast.error(String(err)))
      .finally(() => setLoadingEarlier(false));
  };

  return { list, live: readLive, loadingEarlier, loadEarlier };
}
