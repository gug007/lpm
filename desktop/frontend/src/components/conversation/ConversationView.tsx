import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { AgentSessionRef } from "../../agentSession";
import { conversationRows, type ConversationRow } from "../../conversation/rows";
import { firstNew, seenEntry } from "../../conversation/seen";
import { useConversationFeed } from "../../conversation/useConversationFeed";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { EmptyState } from "../ui/EmptyState";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationJumpButton } from "./ConversationJumpButton";
import { ConversationNewDivider } from "./ConversationNewDivider";
import { ConversationRowView } from "./ConversationRowView";
import { ConversationWorking } from "./ConversationWorking";
import {
  ConversationScopeContext,
  PILL_BUTTON,
  type ConversationActions,
  type ConversationScope,
} from "./conversationScope";
import { useConversationScroll } from "./useConversationScroll";

interface ConversationViewProps {
  /** The live terminal, whose screen holds the agent's question. */
  terminalId: string;
  /** The tab's lasting id, under which where the reader got to is kept. */
  seenKey: string;
  projectName: string;
  session: AgentSessionRef;
  status: PaneAgentStatus | null;
  /** On screen; a hidden view keeps what it has and stops reading. */
  active: boolean;
  actions: ConversationActions;
  onShowTerminal: () => void;
}

const COLUMN = "mx-auto w-full max-w-[760px] px-8";
const PLACEHOLDER = "flex h-full items-center justify-center";

const holds = (row: ConversationRow, id: string) =>
  row.kind === "item" ? row.item.id === id : row.kind === "lookups" && row.calls.some((call) => call.id === id);

// A Claude Code or Codex tab read as a conversation, over its terminal, which
// keeps running underneath: what was asked, what the agent said, and a line for
// each thing it did.
export function ConversationView({
  terminalId,
  seenKey,
  projectName,
  session,
  status,
  active,
  actions,
  onShowTerminal,
}: ConversationViewProps) {
  const { provider, sessionId } = session;
  const live = status?.state === "working" || status?.state === "needs-you";
  const { list, loadingEarlier, loadEarlier } = useConversationFeed(projectName, session, { active, live });
  const rows = useMemo(() => conversationRows(list.items, live), [list.items, live]);
  const [seenAtOpen] = useState(() => seenEntry(seenKey));
  const [newestAtOpen, setNewestAtOpen] = useState<string | undefined>();
  if (list.loaded && newestAtOpen === undefined) setNewestAtOpen(list.items[list.items.length - 1]?.id ?? "");
  const firstNewId = firstNew(list.items, seenAtOpen, newestAtOpen);
  const newRow = firstNewId ? rows.find((row) => holds(row, firstNewId))?.id : undefined;

  const scroller = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLElement>(null);
  // The terminal underneath is hidden while this shows, so the focus it held
  // comes here, where keys scroll the conversation.
  useLayoutEffect(() => {
    const held = document.activeElement;
    if (active && (!held || held === document.body || shell.current?.parentElement?.contains(held))) {
      scroller.current?.focus({ preventScroll: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const scroll = useConversationScroll(scroller, seenKey, list.items, list.loaded, newRow, status?.state, active);
  const scope = useMemo<ConversationScope>(
    () => ({ ...actions, projectName, session: { provider, sessionId }, live }),
    [actions, projectName, provider, sessionId, live],
  );

  return (
    <ConversationScopeContext.Provider value={scope}>
      <section
        ref={shell}
        aria-label="Conversation"
        className="terminal-surface conversation-surface absolute inset-0 z-10 flex flex-col bg-[var(--terminal-bg)] text-[var(--text-primary)]"
      >
        <div
          ref={scroller}
          tabIndex={-1}
          onScroll={scroll.onScroll}
          className="min-h-0 flex-1 overflow-y-auto outline-none"
        >
          {!list.loaded ? (
            <div className={PLACEHOLDER}>
              {list.error ? (
                <EmptyState title="Couldn't load the conversation" body={list.error} />
              ) : (
                <Loader2 size={18} className="animate-spin text-[var(--text-muted)]" aria-label="Loading" />
              )}
            </div>
          ) : list.items.length === 0 && !live ? (
            <div className={PLACEHOLDER}>
              <EmptyState title="No conversation yet" body="What you ask and what the agent answers shows up here." />
            </div>
          ) : (
            <div className={`${COLUMN} flex flex-col gap-2.5 pb-6 pt-4`}>
              {list.more && (
                <button
                  type="button"
                  disabled={loadingEarlier}
                  onClick={() => {
                    scroll.holdPlace();
                    loadEarlier();
                  }}
                  className={`self-center ${PILL_BUTTON}`}
                >
                  {loadingEarlier && <Loader2 size={12} className="animate-spin" />}
                  Show earlier
                </button>
              )}
              {rows.map((row) => (
                <div key={row.id} data-row={row.id} className="flex flex-col gap-2.5">
                  {row.id === newRow && <ConversationNewDivider />}
                  <ConversationRowView row={row} />
                </div>
              ))}
              {status?.state === "working" && <ConversationWorking status={status} />}
              {status?.state === "needs-you" && <ConversationAsk terminalId={terminalId} onShowTerminal={onShowTerminal} />}
              {list.error && <p className="text-xs text-[var(--accent-red-text)]">{list.error}</p>}
            </div>
          )}
        </div>
        {!scroll.atEnd && <ConversationJumpButton count={scroll.newCount} onClick={scroll.jumpToEnd} />}
      </section>
    </ConversationScopeContext.Provider>
  );
}
