import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { AgentSessionRef } from "../../agentSession";
import { providerMeta } from "../../agentStatus";
import { workingActivity } from "../../conversation/activity";
import { waitingStep } from "../../conversation/ask";
import { stoppedAfter } from "../../conversation/notices";
import { previewedEdit } from "../../conversation/preview";
import { entryLabel } from "../../conversation/plainText";
import { conversationRows, livePlan, rowHolds } from "../../conversation/rows";
import { firstNew, seenEntry } from "../../conversation/seen";
import { useConversationFeed } from "../../conversation/useConversationFeed";
import type { PromptItem } from "../../conversation/types";
import { usePendingPrompts } from "../../conversation/usePendingPrompts";
import { useContentZoom } from "../../hooks/useContentZoom";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { blockingDialogOpen } from "../ui/blockingDialog";
import { EmptyState } from "../ui/EmptyState";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationAwaiting } from "./ConversationAwaiting";
import { ConversationFindBar } from "./ConversationFindBar";
import { ConversationBackToReading } from "./ConversationBackToReading";
import { ConversationJumpButton } from "./ConversationJumpButton";
import { ConversationKeys } from "./ConversationKeys";
import { ConversationNewDivider } from "./ConversationNewDivider";
import { ConversationPendingPrompt } from "./ConversationPendingPrompt";
import { ConversationPlan } from "./ConversationPlan";
import { ConversationRewind } from "./ConversationRewind";
import { ConversationRowView } from "./ConversationRowView";
import { ConversationSkeleton } from "./ConversationSkeleton";
import { ConversationStateProvider } from "./ConversationStateProvider";
import { ConversationWorking } from "./ConversationWorking";
import {
  ConversationScopeContext,
  PILL_BUTTON,
  type ConversationActions,
  type ConversationScope,
  type ConversationState,
} from "./conversationScope";
import { useConversationFind } from "./useConversationFind";
import { useConversationScroll } from "./useConversationScroll";
import { useEarlierNearTop } from "./useEarlierNearTop";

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
  /** In the focused pane, where ⌘+ / ⌘− / ⌘0 size the conversation. */
  focused: boolean;
  actions: ConversationActions;
  onShowTerminal: () => void;
}

const COLUMN = "mx-auto w-full max-w-[760px] px-8";
const PLACEHOLDER = "flex h-full items-center justify-center";
const ZOOM_KEY = "lpm.conversation-zoom";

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
  focused,
  actions,
  onShowTerminal,
}: ConversationViewProps) {
  const { provider, sessionId } = session;
  const live = status?.state === "working" || status?.state === "needs-you";
  const feed = useConversationFeed(projectName, session, { active, live });
  const { list, loadingEarlier, loadEarlier } = feed;
  const [seenAtOpen] = useState(() => seenEntry(seenKey));
  const [newestAtOpen, setNewestAtOpen] = useState<string | undefined>();
  if (list.loaded && newestAtOpen === undefined) setNewestAtOpen(list.items[list.items.length - 1]?.id ?? "");
  const firstNewId = firstNew(list.items, seenAtOpen, newestAtOpen);
  const last = list.items[list.items.length - 1];
  // The status turns live a moment before the transcript has the new prompt.
  // Until something is added, the turn the agent finished stays finished, rather
  // than opening up and folding again.
  const [endedOn, setEndedOn] = useState<string>();
  if (!feed.live && last && endedOn !== last.id) setEndedOn(last.id);
  const working = feed.live && last?.id !== endedOn;
  const rows = useMemo(
    () => conversationRows(list.items, working, { splitAt: firstNewId }),
    [list.items, working, firstNewId],
  );
  const newRow = useMemo(
    () => (firstNewId ? rows.find((row) => rowHolds(row, firstNewId))?.id : undefined),
    [rows, firstNewId],
  );
  const plan = useMemo(() => (working ? livePlan(list.items) : null), [working, list.items]);
  const pending = usePendingPrompts(terminalId, list, live);
  // Grey lines where the answer will land, from the moment a prompt goes in
  // until the agent writes something back.
  const awaiting =
    !status?.pause &&
    (pending.some((prompt) => !prompt.queued) ||
      (pending.length === 0 && status?.state === "working" && (!last || last.kind === "prompt")));

  const scroller = useRef<HTMLDivElement>(null);
  const zoom = useContentZoom(active && focused, ZOOM_KEY);
  const { surfaceRef } = zoom;
  const scrollerRef = useCallback(
    (el: HTMLDivElement | null) => {
      scroller.current = el;
      surfaceRef(el);
    },
    [surfaceRef],
  );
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
  const scroll = useConversationScroll(
    scroller,
    seenKey,
    list.items,
    list.loaded,
    newRow,
    `${status?.state}:${pending.length}:${awaiting}`,
    active,
    zoom.zoom,
  );
  const { jumpToEnd } = scroll;
  const showEarlier = () => {
    scroll.holdPlace();
    loadEarlier();
  };
  useEarlierNearTop(scroller, list.items[0]?.id, active && list.loaded && list.more && !loadingEarlier, showEarlier);
  const shownPending = useRef(0);
  // A prompt just sent brings the reader back to the end, to watch it land.
  useLayoutEffect(() => {
    if (pending.length > shownPending.current) jumpToEnd();
    shownPending.current = pending.length;
  }, [pending.length, jumpToEnd]);
  const find = useConversationFind(scroller, rows);
  const revealed = find.searching;
  // ⌘F finds in the conversation, not in the terminal under it. Each press lands
  // in the field again.
  const [findFocus, setFindFocus] = useState(0);
  useKeyboardShortcut(
    { key: "f", meta: true, shift: false, whileTyping: false },
    (event) => {
      if (blockingDialogOpen()) return;
      event.stopPropagation();
      find.show();
      setFindFocus((n) => n + 1);
    },
    active && focused,
    true,
  );
  const scope = useMemo<ConversationScope>(
    () => ({ ...actions, projectName, session: { provider, sessionId }, scroller }),
    [actions, projectName, provider, sessionId],
  );
  const stopped = useMemo(() => stoppedAfter(list.items), [list.items]);
  const newest = last?.id;
  const activity = useMemo(() => workingActivity(list.items), [list.items]);
  const [rewinding, setRewinding] = useState<PromptItem | null>(null);
  const rewind = provider === "claude" && !feed.live ? setRewinding : undefined;
  const preview = useMemo(() => (working ? previewedEdit(list.items) : undefined), [working, list.items]);
  const state = useMemo<ConversationState>(
    () => ({ live: feed.live, revealed, newest, stopped, rewind, preview }),
    [feed.live, revealed, newest, stopped, rewind, preview],
  );

  return (
    <ConversationScopeContext.Provider value={scope}>
      <ConversationStateProvider value={state}>
        <section
          ref={shell}
          aria-label="Chat"
          className="terminal-surface conversation-surface absolute inset-0 z-10 flex flex-col bg-[var(--terminal-bg)] text-[var(--text-primary)]"
        >
          {/* Without anchoring off, Chromium would also keep the place when earlier entries go in, moving it twice. */}
          <div
            ref={scrollerRef}
            tabIndex={-1}
            onScroll={scroll.onScroll}
            className="min-h-0 flex-1 overflow-y-auto outline-none [overflow-anchor:none]"
          >
            {!list.loaded ? (
              list.error ? (
                <div className={PLACEHOLDER}>
                  <EmptyState title="Couldn't load the conversation" body={list.error} />
                </div>
              ) : (
                <div className={`${COLUMN} h-full`} style={{ zoom: zoom.zoom }}>
                  <ConversationSkeleton />
                </div>
              )
            ) : list.items.length === 0 && !live && pending.length === 0 ? (
              <div className={PLACEHOLDER} style={{ zoom: zoom.zoom }}>
                <ConversationKeys agent={provider} />
              </div>
            ) : (
              <div className={`${COLUMN} flex flex-col gap-2.5 pb-6 ${find.open ? "pt-12" : "pt-4"}`} style={{ zoom: zoom.zoom }}>
                {list.more && (
                  <button
                    type="button"
                    disabled={loadingEarlier}
                    onClick={showEarlier}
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
                {pending.map((prompt) => (
                  <ConversationPendingPrompt key={prompt.id} prompt={prompt} />
                ))}
                {awaiting && <ConversationAwaiting />}
                {plan && <ConversationPlan todos={plan} />}
                {status?.state === "working" && (
                  <ConversationWorking status={status} agent={provider} activity={activity} />
                )}
                {status?.state === "needs-you" && (
                  <ConversationAsk
                    terminalId={terminalId}
                    agent={providerMeta(provider).short}
                    since={status.since}
                    step={waitingStep(list.items)}
                    onShowTerminal={onShowTerminal}
                  />
                )}
                {list.error && <p className="text-xs text-[var(--accent-red-text)]">{list.error}</p>}
              </div>
            )}
          </div>
          {find.open && (
            <ConversationFindBar
              find={find}
              focusKey={findFocus}
              more={list.more}
              loadingEarlier={loadingEarlier}
              onEarlier={showEarlier}
            />
          )}
          <ConversationBackToReading scroller={scroller} lower={find.open} />
          {!scroll.atEnd && (
            <ConversationJumpButton
              count={scroll.newCount}
              latest={last && entryLabel(last)}
              terminalId={terminalId}
              needsYou={status?.state === "needs-you"}
              onClick={scroll.jumpToEnd}
            />
          )}
        </section>
        <ConversationRewind
          terminalId={terminalId}
          item={rewinding}
          items={list.items}
          onClose={() => setRewinding(null)}
        />
      </ConversationStateProvider>
    </ConversationScopeContext.Provider>
  );
}
