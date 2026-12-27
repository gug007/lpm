import { useCallback, useEffect, useRef, useState } from "react";
import { AgentConversationClose, AgentConversationPage, AgentConversationPoll } from "../../bridge/commands";
import type { AgentSessionRef } from "../agentSession";
import { toast } from "../notifications/toast";
import type { AnswerVideo } from "./answerVideo";
import type { ChatPin } from "./chatPins";
import type { ConversationItem } from "./types";
import { applyFrame, EMPTY_LIST, prependPage, type ConversationList } from "./list";
import { loadBackTo, saysWords } from "./loadBack";

// The cadence lpm Link's watch keeps while the agent works: it appends all the
// time, and only what it appended is read. A finished agent writes nothing until
// it's asked again.
const POLL_MS = 500;
const IDLE_MS = 2000;
const RETRY_MS = 2000;

/** An entry to look back for: that one, or the nearest that says the words. */
export type Sought = { entry: string } | { words: string };

export interface LookedBack {
  /** The entry looked for; absent when the conversation doesn't hold it. */
  id: string | undefined;
  /** How many entries the list has once it's shown. */
  entries: number;
  show: () => void;
}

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
  /** Loads back as far as entry `id`; false when it isn't there any more. */
  loadBack: (id: string) => Promise<boolean>;
  /**
   * Looks back for an entry, which `show` then loads back to. Null when it
   * couldn't be read, or once `wanted` says nobody waits for it.
   */
  lookBack: (sought: Sought, wanted?: () => boolean) => Promise<LookedBack | null>;
  /** The pins as the computer running the chat just said they are. */
  setPins: (pins: ChatPin[]) => void;
  /** The videos of its answers, said the same way. */
  setVideos: (videos: AnswerVideo[]) => void;
}

interface FeedPace {
  /** The view is on screen; a hidden one keeps its list and stops asking. */
  active: boolean;
  /** The agent is at work or waiting on a question. */
  live: boolean;
  /** Nothing will change it until this does: read it once, then stop asking. */
  once?: boolean;
  schedule?: (read: () => Promise<void>) => Promise<void>;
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
    let watch: string | undefined;
    let stopped = false;
    let asking = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setList(EMPTY_LIST);
    readOnce.current = false;
    const closeWatch = () => {
      if (watch) AgentConversationClose(watch, projectName).catch(() => {});
      watch = undefined;
    };
    const wanted = () => {
      const { active, once } = paceRef.current;
      return !stopped && active && !(once && readOnce.current);
    };
    const read = async () => {
      if (!wanted() || document.hidden) return;
      const { live, once } = paceRef.current;
      watch ??= crypto.randomUUID();
      const frame = await AgentConversationPoll(watch, projectName, provider, sessionId, forkedFrom, agent);
      if (stopped) return;
      if (frame) setList((current) => applyFrame(current, frame));
      // A still chat that couldn't be read is asked again.
      if (once && frame?.ok !== false) readOnce.current = true;
      setReadLive(live);
    };
    const tick = async () => {
      if (asking || !wanted()) return;
      clearTimeout(timer);
      asking = true;
      const { live, schedule } = paceRef.current;
      let wait = live ? POLL_MS : IDLE_MS;
      try {
        await (schedule ? schedule(read) : read());
      } catch (err) {
        if (stopped) return;
        // The host may already have advanced its cursor past the lost reply.
        closeWatch();
        setList((current) => applyFrame(current, { ok: false, error: String(err) }));
        setReadLive(live);
        wait = RETRY_MS;
      }
      asking = false;
      // It changed while this read was out: read again now, not at the next tick.
      if (paceRef.current.live !== live) wait = 0;
      if (!stopped && paceRef.current.active) timer = setTimeout(tick, wait);
    };
    wake.current = () => void tick();
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      closeWatch();
    };
  }, [projectName, provider, sessionId, forkedFrom, agent]);

  // A still chat shown again hasn't changed; one that stirred or went still has.
  useEffect(() => {
    readOnce.current = false;
  }, [pace.live, pace.once]);

  // Shown again, or the agent just took a prompt: ask now, not at the next tick.
  useEffect(() => {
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

  const lookBack = async (what: Sought, wanted?: () => boolean): Promise<LookedBack | null> => {
    const id = "entry" in what ? what.entry : undefined;
    const sought = "entry" in what ? (item: ConversationItem) => item.id === what.entry : saysWords(what.words);
    const first = list.items[0]?.id;
    if (!list.more || !first) return null;
    setLoadingEarlier(true);
    try {
      const page = await loadBackTo(
        sought,
        first,
        (before) => AgentConversationPage(projectName, provider, sessionId, before, agent, id),
        wanted,
      );
      if (!page) return null;
      return {
        id: page.hit,
        entries: page.items.length + list.items.length,
        show: () => setList((now) => prependPage(now, first, page)),
      };
    } catch (err) {
      toast.error(String(err));
      return null;
    } finally {
      setLoadingEarlier(false);
    }
  };
  const loadBack = async (id: string) => {
    const back = await lookBack({ entry: id });
    back?.show();
    return back?.id !== undefined;
  };
  const setPins = useCallback((pins: ChatPin[]) => setList((now) => ({ ...now, pins })), []);

  const setVideos = useCallback((videos: AnswerVideo[]) => setList((now) => ({ ...now, videos })), []);

  return { list, live: readLive, loadingEarlier, loadEarlier, loadBack, lookBack, setPins, setVideos };
}
