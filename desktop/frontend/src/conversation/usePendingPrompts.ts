import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ConversationList } from "./list";
import { onPromptSent, settlePending, type PendingPrompt } from "./pending";
import { useCommandPanel } from "./useCommandPanel";

// How long a prompt may take to show up once the agent isn't at work, as on
// lpm Link: past that it never reached the agent, and says so.
const LAPSE_MS = 12_000;

let nextId = 0;

// The prompts sent to this tab that its conversation doesn't hold yet, oldest
// first, and a way to put away one that failed. Settled before paint, so a
// prompt never shows twice. `panels` when its agent's commands can open one in
// the terminal, to look out for.
export function usePendingPrompts(
  terminalId: string,
  list: ConversationList,
  { live, panels }: { live: boolean; panels: boolean },
) {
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
    const waiting = pending.filter((prompt) => !prompt.failed && !prompt.panel);
    if (live || waiting.length === 0) return;
    const due = (prompt: PendingPrompt) => Math.max(prompt.at, idleSince.current) + LAPSE_MS;
    const wait = Math.max(0, Math.min(...waiting.map(due)) - Date.now());
    const timer = setTimeout(
      () =>
        setPending((was) =>
          was.map((prompt) =>
            prompt.failed || prompt.panel || due(prompt) > Date.now() ? prompt : { ...prompt, failed: true },
          ),
        ),
      wait,
    );
    return () => clearTimeout(timer);
  }, [live, pending]);

  useCommandPanel(terminalId, pending, setPending, panels);

  const dismiss = useCallback((id: string) => setPending((was) => was.filter((prompt) => prompt.id !== id)), []);
  return { pending, dismiss };
}
