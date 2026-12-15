import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { AgentConversationPin, AgentConversationUnpin } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import { placePins, type ChatPin, type PlacedPin } from "../../conversation/chatPins";
import { ABOVE_ROW } from "../../conversation/pinnedPrompt";
import type { ConversationRow } from "../../conversation/rows";
import type { ConversationFeed } from "../../conversation/useConversationFeed";
import { toast } from "../../notifications/toast";
import type { ConversationRowsPlace } from "./ConversationRows";
import type { PinnableMessage } from "./conversationScope";
import type { KeptFolds } from "./keptFolds";

// How long the message a pin leads to stays tinted.
const ARRIVED_MS = 1900;
// A fold just opened is drawn within a few frames, or it was scrolled past.
const FRAMES = 12;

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
  const { pins, more } = feed.list;
  const placed = useMemo(() => placePins(pins ?? NONE, rows, more), [pins, rows, more]);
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

  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const arrive = useCallback(
    ({ pin, row, folded }: PlacedPin) => {
      if (row === undefined) return;
      cancelAnimationFrame(frame.current);
      if (folded) kept.show(row);
      let at = place.current?.toRow(row) ? row : undefined;
      leaveEnd();
      setArrived((was) => ({ id: pin.id, n: (was?.n ?? 0) + 1 }));
      if (!folded) return;
      const settle = (left: number) => {
        const start = place.current?.startOfEntry(pin.id);
        if (start !== undefined) {
          place.current?.toOffset(start - ABOVE_ROW);
          leaveEnd();
          return;
        }
        // Its work opening can have put it on a row that wasn't in the list.
        const now = latest.current.placed.find((placed) => placed.pin.id === pin.id)?.row ?? row;
        if (at !== now && place.current?.toRow(now)) at = now;
        if (left > 0) frame.current = requestAnimationFrame(() => settle(left - 1));
      };
      frame.current = requestAnimationFrame(() => settle(FRAMES));
    },
    [kept, place, leaveEnd],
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
      void feed.loadBack(id).then((there) => {
        if (!there) wanted.current = null;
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
