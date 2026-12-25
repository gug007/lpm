import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAgentStarting } from "../agentStarting";
import { useDelivering } from "../components/terminal/deliveries";
import { runsAsShell } from "../composerShell";
import { Kept } from "./kept";
import type { ConversationList } from "./list";
import { isCommand, newestSettled, onPromptReturned, onPromptSent, settlePending, type PendingPrompt } from "./pending";
import { useCommandPanel, type PanelAgent } from "./useCommandPanel";

// How long a prompt may take to show up once the agent isn't at work, as on
// lpm Link: past that it never reached the agent, and says so.
const LAPSE_MS = 12_000;

let nextId = 0;

interface Left {
  pending: PendingPrompt[];
  known: string | null | undefined;
}

// The prompts still on their way as each chat was left for its terminal, or
// that never got there: they're back with the chat.
const left = new Kept<Left>(20);

// The prompts sent to this tab that its conversation doesn't hold yet, oldest
// first, and a way to put away one that failed. Settled before paint, so a
// prompt never shows twice. `panels` is the agent whose commands can open one in
// the terminal, looked out for while the chat is on screen (`active`).
export function usePendingPrompts(
  terminalId: string,
  list: ConversationList,
  {
    live,
    active,
    panels,
    provider,
    sessionId,
  }: { live: boolean; active: boolean; panels: PanelAgent | null; provider: string; sessionId: string },
) {
  const chat = `${terminalId}\u0000${sessionId}`;
  const [pending, setPending] = useState<PendingPrompt[]>(() => left.get(chat)?.pending ?? []);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  const listRef = useRef(list);
  listRef.current = list;
  const liveRef = useRef(live);
  liveRef.current = live;
  const known = useRef<string | null | undefined>(left.get(chat)?.known);
  const idleSince = useRef(Date.now());
  // What's sent while the agent starts goes out once it's up, and Claude takes its
  // Enter once it has loaded.
  const starting = useAgentStarting(terminalId);
  const delivering = useDelivering(terminalId);
  const underWay = starting || delivering;

  useEffect(
    () =>
      onPromptSent(terminalId, (sent, stay) => {
        // Codex runs a command at once, even while it's at work.
        const runsNow = provider === "codex" && isCommand(sent);
        const queued = liveRef.current && listRef.current.items.length > 0 && !runsNow;
        const shell = runsAsShell(provider, sent.text);
        setPending((was) => [
          ...was,
          { id: `pending:${nextId++}`, ...sent, at: Date.now(), queued, ...(shell && { shell }), ...(stay && { stay }) },
        ]);
      }),
    [terminalId, provider],
  );

  useEffect(
    () =>
      onPromptReturned(terminalId, ({ text }) =>
        setPending((was) => {
          const at = was.findLastIndex((prompt) => !prompt.failed && prompt.text === text);
          return was.filter((_, i) => i !== at);
        }),
      ),
    [terminalId],
  );

  useEffect(
    () => () => {
      // Whether a panel is still up is read afresh.
      left.set(chat, { pending: pendingRef.current.filter((prompt) => !prompt.panel), known: known.current });
    },
    [chat],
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
  }, [live, active, underWay]);

  useEffect(() => {
    // Only the screen tells what became of some commands, and it's read while the chat shows.
    const judged = (prompt: PendingPrompt) => !prompt.failed && !prompt.panel && !prompt.shell && (active || !panels || !isCommand(prompt));
    const waiting = pending.filter(judged);
    if (live || underWay || waiting.length === 0) return;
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
  }, [live, underWay, active, panels, pending]);

  useCommandPanel(terminalId, pending, setPending, active ? panels : null);

  const dismiss = useCallback((id: string) => setPending((was) => was.filter((prompt) => prompt.id !== id)), []);
  return { pending, dismiss };
}
