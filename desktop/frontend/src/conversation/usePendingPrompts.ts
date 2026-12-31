import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAgentStarting } from "../agentStarting";
import { useDelivering } from "../components/terminal/deliveries";
import { runsAsShell } from "../composerShell";
import { Kept } from "./kept";
import { isCommand, newestSettled, onPromptReturned, onPromptSent, predates, settlePending, type PendingPrompt } from "./pending";
import type { ConversationItem } from "./types";
import { useCommandPanel, type PanelAgent } from "./useCommandPanel";
import type { ConversationFeed } from "./useConversationFeed";

// How long a prompt may take to show up once the agent isn't at work, as on
// lpm Link: past that it never reached the agent, and says so.
const LAPSE_MS = 12_000;
// How soon what couldn't be read is asked for again, as often as the feed does.
const RETRY_MS = 2000;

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
  { list, caughtUp, look }: Pick<ConversationFeed, "list" | "caughtUp" | "look">,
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
  const lookRef = useRef(look);
  lookRef.current = look;
  const known = useRef<string | null | undefined>(left.get(chat)?.known);
  // Entries came in between `known` and the list that aren't read yet, as in a chat
  // back on screen, which has only its newest: a prompt can have landed there.
  const [behind, setBehind] = useState(false);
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
        const after = listRef.current.loaded ? newestSettled(listRef.current.items) : undefined;
        setPending((was) => [
          ...was,
          { id: `pending:${nextId++}`, ...sent, at: Date.now(), after, queued, ...(shell && { shell }), ...(stay && { stay }) },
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

  // Settles the prompts by `items`, unless entries from since the oldest was sent
  // can be missing before them. Says whether it did.
  const settleBy = useCallback((items: ConversationItem[], fromStart: boolean): boolean => {
    const from = known.current;
    const [oldest] = pendingRef.current;
    if (oldest && !fromStart && !items.some(predates(oldest, from))) return false;
    known.current = newestSettled(items);
    setPending((was) => settlePending(was, items, from));
    setBehind(false);
    return true;
  }, []);

  useLayoutEffect(() => {
    if (!list.loaded || newestSettled(list.items) === known.current) return;
    if (!settleBy(list.items, !list.more)) setBehind(true);
  }, [list.items, list.loaded, list.more, settleBy]);

  const reading = behind && caughtUp && pending.length > 0;
  useEffect(() => {
    if (!reading) return;
    let wanted = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      if (settleBy(listRef.current.items, !listRef.current.more)) return;
      const sought = predates(pendingRef.current[0], known.current);
      const back = await lookRef.current(sought, () => wanted).catch(() => null);
      if (!wanted) return;
      const items = back?.onward();
      if (!back || !items || !settleBy(items, back.id === undefined)) retry = setTimeout(read, RETRY_MS);
    };
    void read();
    return () => {
      wanted = false;
      clearTimeout(retry);
    };
  }, [reading, settleBy]);

  // One the list already has doesn't show twice while the rest is read.
  const shown = useMemo(
    () => (behind ? settlePending(pending, list.items, undefined) : pending),
    [behind, pending, list.items],
  );

  useEffect(() => {
    if (!live) idleSince.current = Date.now();
  }, [live, caughtUp, underWay]);

  useEffect(() => {
    const judged = (prompt: PendingPrompt) => !prompt.failed && !prompt.panel && !prompt.shell;
    const waiting = pending.filter(judged);
    // A chat out of sight isn't read, so nothing says yet what became of its prompts.
    if (live || underWay || !caughtUp || behind || waiting.length === 0) return;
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
  }, [live, underWay, caughtUp, behind, pending]);

  useCommandPanel(terminalId, shown, setPending, active ? panels : null);

  const dismiss = useCallback((id: string) => setPending((was) => was.filter((prompt) => prompt.id !== id)), []);
  return { pending: shown, dismiss };
}
