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
  loadingEarlier: boolean;
  loadEarlier: () => void;
}

interface FeedPace {
  /** The view is on screen; a hidden one keeps its list and stops asking. */
  active: boolean;
  /** The agent is at work or waiting on a question. */
  live: boolean;
}

// One tab's conversation, read while the view shows it.
export function useConversationFeed(projectName: string, session: AgentSessionRef, pace: FeedPace): ConversationFeed {
  const [list, setList] = useState<ConversationList>(EMPTY_LIST);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const paceRef = useRef(pace);
  paceRef.current = pace;
  const wake = useRef(() => {});
  const { provider, sessionId } = session;

  useEffect(() => {
    const watch = crypto.randomUUID();
    let stopped = false;
    let asking = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setList(EMPTY_LIST);
    const tick = async () => {
      if (stopped || asking) return;
      clearTimeout(timer);
      asking = true;
      let wait = paceRef.current.live ? POLL_MS : IDLE_MS;
      if (paceRef.current.active && document.visibilityState === "visible") {
        try {
          const frame = await AgentConversationPoll(watch, projectName, provider, sessionId);
          if (frame && !stopped) setList((current) => applyFrame(current, frame));
        } catch (err) {
          if (!stopped) setList((current) => applyFrame(current, { ok: false, error: String(err) }));
          wait = RETRY_MS;
        }
      }
      asking = false;
      if (!stopped) timer = setTimeout(tick, wait);
    };
    wake.current = () => void tick();
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      AgentConversationClose(watch, projectName).catch(() => {});
    };
  }, [projectName, provider, sessionId]);

  // Shown again, or the agent just took a prompt: ask now, not at the next tick.
  useEffect(() => {
    if (pace.active) wake.current();
  }, [pace.active, pace.live]);

  const loadEarlier = () => {
    const first = list.items[0]?.id;
    if (!list.more || !first || loadingEarlier) return;
    setLoadingEarlier(true);
    AgentConversationPage(projectName, provider, sessionId, first)
      .then((page) => setList((now) => prependPage(now, first, page)))
      .catch((err) => toast.error(String(err)))
      .finally(() => setLoadingEarlier(false));
  };

  return { list, loadingEarlier, loadEarlier };
}
