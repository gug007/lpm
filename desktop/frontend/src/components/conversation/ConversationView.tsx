import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { AgentSessionRef } from "../../agentSession";
import type { ComposerValue } from "../../composerValue";
import { providerMeta } from "../../agentStatus";
import { turnTokens, workingActivity } from "../../conversation/activity";
import { askedSteps } from "../../conversation/ask";
import { closingQuestion } from "../../conversation/closingQuestion";
import { stoppedAfter } from "../../conversation/notices";
import { previewedEdit } from "../../conversation/preview";
import { entryLabel } from "../../conversation/plainText";
import { conversationRows, livePlan, rowHolds } from "../../conversation/rows";
import { firstNew, seenEntry } from "../../conversation/seen";
import { startsTurn } from "../../conversation/teammates";
import { useConversationFeed } from "../../conversation/useConversationFeed";
import { usePendingPrompts } from "../../conversation/usePendingPrompts";
import { useLateAsk } from "../../conversation/useLateAsk";
import { usePromptAhead } from "../../conversation/usePromptAhead";
import { useContentZoom } from "../../hooks/useContentZoom";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { useClaudeStartingAsk } from "../../store/claudeStarting";
import { setConversationAsked } from "../../store/conversationAsked";
import { focusComposer } from "../../store/composerDrafts";
import { setConversationUsage, type TerminalUsage } from "../../store/conversationUsage";
import { AgentConversationView } from "./AgentConversationView";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationAskedReply } from "./ConversationAskedReply";
import { ConversationAwaiting } from "./ConversationAwaiting";
import { ConversationEarlier } from "./ConversationEarlier";
import { ConversationFindBar } from "./ConversationFindBar";
import { ConversationBackToReading } from "./ConversationBackToReading";
import { ConversationJumpButton } from "./ConversationJumpButton";
import { ConversationLoading } from "./ConversationLoading";
import { ConversationStart } from "./ConversationStart";
import { ConversationPendingPrompt } from "./ConversationPendingPrompt";
import { ConversationPlan } from "./ConversationPlan";
import { ConversationCommands } from "./ConversationCommands";
import { ConversationRewind } from "./ConversationRewind";
import { ConversationRows, type ConversationRowsPlace } from "./ConversationRows";
import { ConversationStateProvider } from "./ConversationStateProvider";
import { ConversationTray } from "./ConversationTray";
import { ConversationWorking } from "./ConversationWorking";
import {
  COLUMN,
  ConversationScopeContext,
  type ConversationActions,
  type ConversationScope,
  type ConversationState,
} from "./conversationScope";
import { useChatFind } from "./useChatFind";
import { useFindIntent } from "./useFindIntent";
import { useHandedBack } from "./useHandedBack";
import { useRewind } from "./useRewind";
import { useAgentTray } from "./useAgentTray";
import { useConversationScroll } from "./useConversationScroll";
import { useEarlierNearTop } from "./useEarlierNearTop";
import { KeptFolds } from "./keptFolds";
import { useChatFolds } from "./useChatFolds";
import { ConversationKeptContext } from "./useKept";
import { usePromptQuotes } from "./usePromptQuotes";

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
  useHandedBack(terminalId, list.items, projectName, session);
  const meter = useMemo<TerminalUsage | undefined>(() => {
    const metered = provider === "claude" || provider === "codex" ? provider : null;
    return list.usage && metered ? { usage: list.usage, provider: metered, projectName } : undefined;
  }, [list.usage, provider, projectName]);
  useEffect(() => setConversationUsage(seenKey, meter ?? null), [seenKey, meter]);
  useEffect(() => () => setConversationUsage(seenKey, null), [seenKey]);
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
  const busy = status?.state === "working";
  const activity = useMemo(() => workingActivity(list.items), [list.items]);
  const tray = useAgentTray(terminalId, list.items, feed.live, busy, activity);
  const agentOpen = tray.open !== null;
  const { pending, dismiss: dismissPending } = usePendingPrompts(terminalId, list, {
    live,
    panels: active && provider === "claude",
  });
  const ahead = usePromptAhead(last, status, newestAtOpen);
  // Grey lines where the answer will land, from the moment a prompt goes in
  // until the agent writes something back.
  const awaiting =
    !status?.pause &&
    (pending.some((prompt) => !prompt.queued && !prompt.failed && !prompt.panel) ||
      (pending.length === 0 && (status?.state === "working" || ahead) && (!last || startsTurn(last))));
  // A finished reply that ends on a question waits on the reader, and the
  // composer says it takes the answer.
  const asked = useMemo(
    () => (!feed.live && !ahead && pending.length === 0 && last?.kind === "text" ? closingQuestion(last.text) : null),
    [feed.live, ahead, pending.length, last],
  );
  const needsYou = status?.state === "needs-you" && !ahead;
  // An agent waiting at its own input after a reply that ends on a question:
  // the ask card puts the question, when there's no dialog on its screen.
  const waitingOn = useMemo(
    () => (needsYou && pending.length === 0 && last?.kind === "text" ? closingQuestion(last.text) : null),
    [needsYou, pending.length, last],
  );
  const answers = asked !== null || waitingOn !== null;
  useEffect(() => setConversationAsked(seenKey, answers), [seenKey, answers]);
  useEffect(() => () => setConversationAsked(seenKey, false), [seenKey]);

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
  const rowsPlace = useRef<ConversationRowsPlace | null>(null);
  const [kept] = useState(() => new KeptFolds());
  useChatFolds(kept, list.items, active && focused && !agentOpen);
  const [drafts] = useState(() => new Map<string, ComposerValue>());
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
    `${status?.state}:${pending.length}:${awaiting}`,
    active,
    zoom.zoom,
    rowsPlace,
  );
  const { jumpToEnd, leaveEnd } = scroll;
  useEarlierNearTop(scroller, list.items[0]?.id, active && list.loaded && list.more && !loadingEarlier, loadEarlier);
  const shownPending = useRef(0);
  // A prompt just sent brings the reader back to the end, to watch it land.
  useLayoutEffect(() => {
    if (pending.length > shownPending.current) jumpToEnd();
    shownPending.current = pending.length;
  }, [pending.length, jumpToEnd]);
  const findable = active && focused && !agentOpen;
  const { find, focusKey, focusField } = useChatFind(scroller, rows, rowsPlace, leaveEnd, findable);
  const revealed = find.searching;
  useFindIntent(find, sessionId, active, focusField);
  const quotes = usePromptQuotes(list.items, rows, rowsPlace, providerMeta(provider).short);
  const { openAgent, listed } = tray;
  const scope = useMemo<ConversationScope>(
    () => ({
      ...actions,
      ...quotes,
      projectName,
      terminalId,
      session: { provider, sessionId },
      scroller,
      drafts,
      openAgent: provider === "claude" ? openAgent : undefined,
    }),
    [actions, quotes, projectName, terminalId, provider, sessionId, drafts, openAgent],
  );
  const stopped = useMemo(() => stoppedAfter(list.items), [list.items]);
  const newest = last?.id;
  const offersSteps =
    !feed.live && !ahead && pending.length === 0 && last?.kind === "text" && !(asked && asked.options.length > 0);
  const nextSteps = offersSteps ? newest : undefined;
  const tokens = useMemo(() => turnTokens(list.items), [list.items]);
  const { rewind, resend, ask } = useRewind({
    terminalId,
    projectName,
    session,
    items: list.items,
    working: live,
    turnLive: feed.live,
    edit: actions.edit,
  });
  const preview = useMemo(() => (working ? previewedEdit(list.items) : undefined), [working, list.items]);
  const compaction = useMemo(
    () => list.items.findLast((item) => item.kind === "notice" && item.notice === "compacted")?.id,
    [list.items],
  );
  const state = useMemo<ConversationState>(
    () => ({ live: feed.live, revealed, newest, nextSteps, stopped, rewind, resend, preview, meter, compaction, listed }),
    [feed.live, revealed, newest, nextSteps, stopped, rewind, resend, preview, meter, compaction, listed],
  );
  const lateAsk = useLateAsk(needsYou, busy);
  const startAsk = useClaudeStartingAsk(terminalId, status !== null) && active && pending.length === 0;
  const workingShown = busy && !lateAsk.asking;
  const tailShown =
    pending.length > 0 || awaiting || Boolean(plan) || busy || needsYou || Boolean(asked) || Boolean(list.error);

  return (
    <ConversationScopeContext.Provider value={scope}>
      <ConversationKeptContext.Provider value={kept}>
      <ConversationStateProvider value={state}>
        <section
          ref={shell}
          aria-label="Chat"
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !agentOpen || event.defaultPrevented) return;
            event.preventDefault();
            tray.close();
          }}
          className="terminal-surface conversation-surface absolute inset-0 z-10 flex flex-col bg-[var(--terminal-bg)] text-[var(--text-primary)]"
        >
          <div className="relative flex min-h-0 flex-1 flex-col">
          {/* Without anchoring off, Chromium would also keep the place when earlier entries go in, moving it twice. */}
          <div
            ref={scrollerRef}
            tabIndex={-1}
            onScroll={scroll.onScroll}
            aria-hidden={agentOpen || undefined}
            className={`min-h-0 flex-1 overflow-y-auto outline-none [overflow-anchor:none] ${agentOpen ? "invisible" : ""}`}
          >
            {!list.loaded ? (
              <ConversationLoading error={list.error} title="Couldn't load the conversation" zoom={zoom.zoom} />
            ) : list.items.length === 0 && !live && pending.length === 0 ? (
              <div className={PLACEHOLDER} style={{ zoom: zoom.zoom }}>
                <ConversationStart terminalId={terminalId} agent={provider} active={active} onShowTerminal={onShowTerminal} />
              </div>
            ) : (
              <ConversationRows
                scroller={scroller}
                rows={rows}
                newRow={newRow}
                zoom={zoom.zoom}
                all={find.searching}
                place={rowsPlace}
                onResize={scroll.onRowsResize}
                pin={!find.open}
                header={<div className={`${COLUMN} ${find.open ? "pt-12" : "pt-4"}`} style={{ zoom: zoom.zoom }} />}
                earlier={list.more && <ConversationEarlier loading={loadingEarlier} zoom={zoom.zoom} onLoad={loadEarlier} />}
                footer={
                  <div
                    className={`${COLUMN} flex flex-col gap-2.5 pb-6 ${tailShown && rows.length > 0 ? "pt-2.5" : ""}`}
                    style={{ zoom: zoom.zoom }}
                  >
                    {pending.map((prompt) => (
                      <ConversationPendingPrompt
                        key={prompt.id}
                        prompt={prompt}
                        onDismiss={dismissPending}
                        onShowTerminal={onShowTerminal}
                      />
                    ))}
                    {awaiting && <ConversationAwaiting />}
                    {plan && <ConversationPlan id={plan.id} todos={plan.todos} />}
                    {status && workingShown && (
                      <ConversationWorking status={status} agent={provider} activity={activity} tokens={tokens} />
                    )}
                    {status && (needsYou || lateAsk.late) && (
                      <ConversationAsk
                        terminalId={terminalId}
                        agent={providerMeta(provider).short}
                        since={needsYou ? status.since : null}
                        steps={askedSteps(list.items)}
                        late={!needsYou}
                        question={waitingOn}
                        onAsking={lateAsk.onAsking}
                        onShowTerminal={onShowTerminal}
                      />
                    )}
                    {startAsk && (
                      <ConversationAsk
                        terminalId={terminalId}
                        agent={providerMeta(provider).short}
                        since={null}
                        late
                        onShowTerminal={onShowTerminal}
                      />
                    )}
                    {asked && asked.options.length > 0 && (
                      <ConversationAskedReply
                        agent={providerMeta(provider).short}
                        asked={asked}
                        onAnswer={() => focusComposer(terminalId)}
                      />
                    )}
                    {list.error &&<p className="text-xs text-[var(--accent-red-text)]">{list.error}</p>}
                  </div>
                }
              />
            )}
          </div>
          {tray.open ? (
            <AgentConversationView
              key={tray.open.id}
              projectName={projectName}
              session={session}
              agent={tray.open}
              active={active}
              focused={focused}
              zoom={zoom.zoom}
              actions={actions}
              onBack={tray.close}
            />
          ) : (
            <>
              {find.open && (
                <ConversationFindBar
                  find={find}
                  focusKey={focusKey}
                  more={list.more}
                  loadingEarlier={loadingEarlier}
                  onEarlier={loadEarlier}
                  projectName={projectName}
                  sessionId={sessionId}
                  chats={actions.chats}
                />
              )}
              <ConversationBackToReading scroller={scroller} lower={find.open} />
              {!scroll.atEnd && (
                <ConversationJumpButton
                  count={scroll.newCount}
                  latest={last && entryLabel(last)}
                  terminalId={terminalId}
                  needsYou={needsYou}
                  onClick={scroll.jumpToEnd}
                />
              )}
            </>
          )}
          </div>
          {tray.agents.length > 0 && (
            <ConversationTray
              agents={tray.agents}
              open={tray.open?.id ?? null}
              folded={tray.folded}
              mainStep={workingShown && !agentOpen ? undefined : tray.mainStep}
              zoom={zoom.zoom}
              onOpen={tray.openAgent}
              onMain={tray.close}
              onFold={tray.onFold}
              onLeave={() => focusComposer(terminalId)}
            />
          )}
        </section>
        <ConversationRewind ask={ask} />
        {provider === "claude" && <ConversationCommands terminalId={terminalId} active={active} feed={feed} />}
      </ConversationStateProvider>
      </ConversationKeptContext.Provider>
    </ConversationScopeContext.Provider>
  );
}
