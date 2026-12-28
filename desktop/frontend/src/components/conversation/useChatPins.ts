import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { AgentConversationPin, AgentConversationUnpin } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import { placePins, type ChatPin, type PlacedPin } from "../../conversation/chatPins";
import { NOT_THERE } from "../../conversation/loadBack";
import type { ConversationRow } from "../../conversation/rows";
import type { ConversationFeed } from "../../conversation/useConversationFeed";
import { toast } from "../../notifications/toast";
import type { ConversationRowsPlace } from "./ConversationRows";
import type { PinnableMessage } from "./conversationScope";
import type { KeptFolds } from "./keptFolds";
import { useToEntry } from "./useToEntry";

// How long the message a pin leads to stays tinted.
const ARRIVED_MS = 1900;

export interface ChatPins {
  placed: PlacedPin[];
  /** The messages pinned, by entry. */
  pinned: ReadonlySet<string>;
  /** The message a pin just led to; `n` tells one arrival from the next. */
  arrived: { id: string; n: number } | undefined;
  /** The pin whose message is being loaded back to. */
  finding: string | null;
  goTo: (id: string) => void;
  unpin: (id: string) => void;
  /** Pins a message, or unpins one that is; absent where pins can't be kept. */
  toggle: ((message: PinnableMessage) => void) | undefined;
}

// The chat's pinned messages, and the way back to each: one not loaded yet is
// loaded back to first, and one folded into a turn's work has the work opened.
// `rows` hold every message, also one this view of the chat leaves out until then.
export function useChatPins(
  feed: ConversationFeed,
  rows: ConversationRow[],
  place: RefObject<ConversationRowsPlace | null>,
  kept: KeptFolds,
  leaveEnd: () => void,
  projectName: string,
  { provider, sessionId }: AgentSessionRef,
): ChatPins {
  const { pins, more, items } = feed.list;
  const since = pins?.length ? items.find((item) => item.at !== undefined)?.at : undefined;
  const placed = useMemo(() => placePins(pins ?? NONE, rows, more, since), [pins, rows, more, since]);
  const pinned = useMemo(() => new Set(pins?.map((pin) => pin.id)), [pins]);
  const [arrived, setArrived] = useState<ChatPins["arrived"]>();
  const [finding, setFinding] = useState<string | null>(null);
  const latest = useRef({ feed, placed, pinned, finding });
  latest.current = { feed, placed, pinned, finding };

  useEffect(() => {
    if (!arrived) return;
    const timer = setTimeout(() => setArrived(undefined), ARRIVED_MS);
    return () => clearTimeout(timer);
  }, [arrived]);

  const toEntry = useToEntry(kept, place, leaveEnd);
  const arrive = useCallback(
    ({ pin, row, folded }: PlacedPin) => {
      if (row === undefined) return;
      toEntry(pin.id, row, folded && (() => latest.current.placed.find((now) => now.pin.id === pin.id)?.row));
      setArrived((was) => ({ id: pin.id, n: (was?.n ?? 0) + 1 }));
    },
    [toEntry],
  );

  // Once what was loaded back to it is drawn.
  const wanted = useRef<string | null>(null);
  useLayoutEffect(() => {
    const at = placed.find(({ pin, row }) => pin.id === wanted.current && row !== undefined);
    if (!at) return;
    wanted.current = null;
    arrive(at);
  }, [placed, arrive]);

  const goTo = useCallback(
    (id: string) => {
      const { feed, placed, finding } = latest.current;
      const at = placed.find(({ pin }) => pin.id === id);
      if (!at || finding) return;
      if (at.row !== undefined) return arrive(at);
      wanted.current = id;
      setFinding(id);
      void feed.loadBack(id).then((loaded) => {
        if (loaded !== "there") wanted.current = null;
        if (loaded === "gone") toast.error(NOT_THERE);
        setFinding(null);
      });
    },
    [arrive],
  );

  const changed = useCallback((change: Promise<ChatPin[]>) => {
    const { setPins } = latest.current.feed;
    change.then(setPins).catch((err) => toast.error(String(err)));
  }, []);
  const unpin = useCallback(
    (id: string) => changed(AgentConversationUnpin(projectName, provider, sessionId, id)),
    [changed, projectName, provider, sessionId],
  );
  const toggle = useCallback(
    ({ id, at, text }: PinnableMessage) => {
      if (latest.current.pinned.has(id)) unpin(id);
      else changed(AgentConversationPin(projectName, provider, sessionId, id, at, text));
    },
    [changed, unpin, projectName, provider, sessionId],
  );

  return { placed, pinned, arrived, finding, goTo, unpin, toggle: pins ? toggle : undefined };
}

const NONE: ChatPin[] = [];
