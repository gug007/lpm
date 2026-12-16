import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ConversationList } from "./list";
import { isCommand, newestSettled, onPromptSent, settlePending, type PendingPrompt } from "./pending";
import { useCommandPanel, type PanelAgent } from "./useCommandPanel";

// How long a prompt may take to show up once the agent isn't at work, as on
// lpm Link: past that it never reached the agent, and says so.
const LAPSE_MS = 12_000;

let nextId = 0;

// The prompts sent to this tab that its conversation doesn't hold yet, oldest
// first, and a way to put away one that failed. Settled before paint, so a
// prompt never shows twice. `panels` is the agent whose commands can open one in
// the terminal, looked out for while the chat is on screen (`active`).
export function usePendingPrompts(
  terminalId: string,
  list: ConversationList,
  { live, active, panels }: { live: boolean; active: boolean; panels: PanelAgent | null },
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
      onPromptSent(terminalId, (text, stay) => {
        const queued = liveRef.current && listRef.current.items.length > 0;
        setPending((was) => [...was, { id: `pending:${nextId++}`, text, at: Date.now(), queued, ...(stay && { stay }) }]);
      }),
    [terminalId],
  );

  useLayoutEffect(() => {
    if (!list.loaded) return;
    const newest = newestSettled(list.items);
    const from = known.current;
    if (newest === from) return;
    known.current = newest;
    setPending((was) => settlePending(was, list.items, from));
  }, [list.items, list.loaded]);

  useEffect(() => {
    if (!live) idleSince.current = Date.now();
  }, [live, active]);

  useEffect(() => {
    // Only the screen tells what became of some commands, and it's read while the chat shows.
    const judged = (prompt: PendingPrompt) => !prompt.failed && !prompt.panel && (active || !panels || !isCommand(prompt));
    const waiting = pending.filter(judged);
    if (live || waiting.length === 0) return;
    const due = (prompt: PendingPrompt) => Math.max(prompt.at, idleSince.current) + LAPSE_MS;
    const wait = Math.max(0, Math.min(...waiting.map(due)) - Date.now());
    const timer = setTimeout(
      () =>
        setPending((was) =>
          was.map((prompt) =>
            judged(prompt) && due(prompt) <= Date.now() ? { ...prompt, failed: true } : prompt,
          ),
        ),
      wait,
    );
    return () => clearTimeout(timer);
  }, [live, active, panels, pending]);

  useCommandPanel(terminalId, pending, setPending, active ? panels : null);

  const dismiss = useCallback((id: string) => setPending((was) => was.filter((prompt) => prompt.id !== id)), []);
  return { pending, dismiss };
}
