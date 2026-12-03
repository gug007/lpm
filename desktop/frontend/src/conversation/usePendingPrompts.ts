import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ConversationList } from "./list";
import { onPromptSent, settlePending, type PendingPrompt } from "./pending";

// How long a prompt may take to show up once the agent isn't at work, as on
// lpm Link: past that it never reached the agent.
const LAPSE_MS = 12_000;

let nextId = 0;

// The prompts sent to this tab that its conversation doesn't hold yet, oldest
// first. Settled before paint, so a prompt never shows twice.
export function usePendingPrompts(terminalId: string, list: ConversationList, live: boolean): PendingPrompt[] {
  const [pending, setPending] = useState<PendingPrompt[]>([]);
  const listRef = useRef(list);
  listRef.current = list;
  const liveRef = useRef(live);
  liveRef.current = live;
  const known = useRef<string | null | undefined>(undefined);
  const idleSince = useRef(Date.now());

  useEffect(
    () =>
      onPromptSent(terminalId, (text) => {
        const queued = liveRef.current && listRef.current.items.length > 0;
        setPending((was) => [...was, { id: `pending:${nextId++}`, text, at: Date.now(), queued }]);
      }),
    [terminalId],
  );

  useLayoutEffect(() => {
    if (!list.loaded) return;
    const newest = list.items[list.items.length - 1]?.id ?? null;
    const from = known.current;
    if (newest === from) return;
    known.current = newest;
    setPending((was) => settlePending(was, list.items, from));
  }, [list.items, list.loaded]);

  useEffect(() => {
    if (!live) idleSince.current = Date.now();
  }, [live]);

  useEffect(() => {
    if (live || pending.length === 0) return;
    const due = (prompt: PendingPrompt) => Math.max(prompt.at, idleSince.current) + LAPSE_MS;
    const wait = Math.max(0, Math.min(...pending.map(due)) - Date.now());
    const timer = setTimeout(() => setPending((was) => was.filter((prompt) => due(prompt) > Date.now())), wait);
    return () => clearTimeout(timer);
  }, [live, pending]);

  return pending;
}
