import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { AgentSessionRef } from "../../agentSession";
import type { ComposerValue } from "../../composerValue";
import { providerMeta } from "../../agentStatus";
import { turnTokens, workingActivity } from "../../conversation/activity";
import { withoutQuestion } from "../../conversation/ask";
import { useChatView } from "../../conversation/chatView";
import { useChatReader } from "../../tts/chatReading";
import { closingQuestion } from "../../conversation/closingQuestion";
import { forkMarksKey, type ForkMark } from "../../conversation/forkMarks";
import { noticeKind, stoppedAfter } from "../../conversation/notices";
import { previewedEdit } from "../../conversation/preview";
import { entryLabel } from "../../conversation/plainText";
import { conversationRows, livePlan } from "../../conversation/rows";
import { firstNew, seenEntry } from "../../conversation/seen";
import { startsTurn } from "../../conversation/teammates";
import { isSaid, rowAt } from "../../conversation/viewRows";
import { useConversationFeed } from "../../conversation/useConversationFeed";
import { panelAgent } from "../../conversation/useCommandPanel";
import { isCommand } from "../../conversation/pending";
import { usePendingPrompts } from "../../conversation/usePendingPrompts";
import { useLateAsk } from "../../conversation/useLateAsk";
import { useTellLimitCard } from "../../conversation/limitCard";
import { useScreenAsk } from "../../conversation/useScreenAsk";
import { usePromptAhead } from "../../conversation/usePromptAhead";
import { useContentZoom } from "../../hooks/useContentZoom";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { useToday } from "../../hooks/useToday";
import { closeChatAudio } from "../../store/chatAudio";
import { setConversationAsked } from "../../store/conversationAsked";
import { focusComposer } from "../../store/composerDrafts";
import { setConversationUsage, type TerminalUsage } from "../../store/conversationUsage";
import { AgentConversationView } from "./AgentConversationView";
import { ConversationAskDock } from "./ConversationAskDock";
import { ConversationAwaiting } from "./ConversationAwaiting";
import { ConversationEarlier } from "./ConversationEarlier";
import { ConversationFindBar } from "./ConversationFindBar";
import { ConversationFindMarks } from "./ConversationFindMarks";
import { ConversationBackToReading } from "./ConversationBackToReading";
import { ConversationCommentsPill } from "./ConversationCommentsPill";
import { ConversationJumpButton } from "./ConversationJumpButton";
import { ConversationLoading } from "./ConversationLoading";
import { ConversationStart } from "./ConversationStart";
import { ConversationPendingPrompts } from "./ConversationPendingPrompts";
import { ConversationPlan } from "./ConversationPlan";
import { ConversationCommands } from "./ConversationCommands";
import { ConversationRewind } from "./ConversationRewind";
import { ConversationRows, type ConversationRowsPlace } from "./ConversationRows";
import { ConversationSelectionBar } from "./ConversationSelectionBar";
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
import { usePromptKeys } from "./usePromptKeys";
import { useChatPins } from "./useChatPins";
import { useChatRows, useChatViewPicked } from "./useChatRows";
import { useFindIntent } from "./useFindIntent";
import { useShowOnceLoaded } from "./useShowOnceLoaded";
import { useHandedBack } from "./useHandedBack";
import { useAgentNewsShown } from "./useAgentNewsShown";
import { useKeepLeftPlace, useLeftPlace } from "./useLeftPlace";
import { useRewind } from "./useRewind";
import { useAgentTray } from "./useAgentTray";
import { useConversationScroll } from "./useConversationScroll";
import { useEarlierNearTop } from "./useEarlierNearTop";
import { KeptFolds } from "./keptFolds";
import { useChatFolds } from "./useChatFolds";
import { ConversationKeptContext } from "./useKept";
import { useAgentVideos, useVideoReady } from "./video/useAgentVideos";
import { useAnswerVideos } from "./video/useAnswerVideos";
import { usePromptQuotes } from "./usePromptQuotes";
import { NO_TURNS, useSentPrompts } from "./useSentPrompts";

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
  /** Where this chat and its forks part. */
  forks?: ForkMark[];
}

const PLACEHOLDER = "flex h-full items-center justify-center";
const ZOOM_KEY = "lpm.conversation-zoom";

// An agent's tab read as a conversation, over its terminal, which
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
  forks,
}: ConversationViewProps) {
  const { provider, sessionId } = session;
  const live = status?.state === "working" || status?.state === "needs-you";
  const feed = useConversationFeed(projectName, session, { active, live });
  const { list, loadingEarlier, loadEarlier } = feed;
  const chatView = useChatView();
  const { left, reached, forget } = useLeftPlace(seenKey, terminalId, sessionId, chatView, active, feed);
  const loaded = list.loaded && reached;
  useHandedBack(terminalId, list.items, projectName, session);
  const meter = useMemo<TerminalUsage | undefined>(() => {
    const metered = provider === "claude" || provider === "codex" ? provider : null;
    return list.usage && metered ? { usage: list.usage, provider: metered, projectName, terminalId } : undefined;
  }, [list.usage, provider, projectName, terminalId]);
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
  const [unfolded, setUnfolded] = useState(NO_TURNS);
  const forksKey = forkMarksKey(forks ?? []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the marks change only when their key does
  const forkMarks = useMemo(() => forks ?? [], [forksKey]);
  const today = useToday();
  const chatRows = useMemo(
    () =>
      conversationRows(working ? withoutQuestion(list.items) : list.items, working, {
        splitAt: firstNewId,
        forks: forkMarks,
        unfolded,
        now: today,
      }),
    [list.items, working, firstNewId, forkMarks, unfolded, today],
  );
  const agentVideos = useAgentVideos(chatRows, list.items, list.agentVideos);
  const { rows } = agentVideos;
  const focus = chatView === "focus";
  const plan = useMemo(() => (working && !focus ? livePlan(list.items) : null), [working, focus, list.items]);
  const busy = status?.state === "working";
  const activity = useMemo(() => workingActivity(list.items), [list.items]);
  const tray = useAgentTray(terminalId, list.items, feed.live, { busy, asking: status?.state === "needs-you", activity });
  const agentOpen = tray.open !== null;
  const { pending, dismiss: dismissPending } = usePendingPrompts(terminalId, feed, {
    live,
    active,
    panels: panelAgent(provider),
    provider,
    sessionId,
  });
  const ahead = usePromptAhead(last, status, newestAtOpen);
  // Grey lines where the answer will land, from the moment a prompt goes in
  // until the agent writes something back or its working line shows.
  const awaiting =
    !status?.pause &&
    (pending.some((prompt) => !prompt.queued && !prompt.failed && !prompt.panel && !prompt.shell) ||
      (pending.length === 0 && (status?.state === "working" || ahead) && (!last || startsTurn(last))));
  // A finished reply that ends on a question waits on the reader, and the
  // composer says it takes the answer.
  const asked = useMemo(
    () => (!feed.live && !ahead && pending.length === 0 && last?.kind === "text" ? closingQuestion(last.text) : null),
    [feed.live, ahead, pending.length, last],
  );
  const needsYou = status?.state === "needs-you" && !ahead;
  // An agent waiting at its own input after a reply that ends on a question:
  // it waits on that question, when there's no dialog on its screen.
  const waitingOn = useMemo(
    () => (needsYou && pending.length === 0 && last?.kind === "text" ? closingQuestion(last.text) : null),
    [needsYou, pending.length, last],
  );
  // The panel of a command sent since then is its prompt's to point to: nothing waits under it.
  const opened = needsYou && pending.some((prompt) => isCommand(prompt) && prompt.at > (status.since ?? Infinity));
  const readsScreen = active && !needsYou && (!busy || provider === "claude");
  const { asking: screenAsk, aside } = useScreenAsk(readsScreen ? terminalId : null, busy);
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
  const [kept] = useState(() => left?.folds ?? new KeptFolds());
  useChatFolds(kept, list.items, active && focused && !agentOpen);
  useChatViewPicked(kept, rowsPlace);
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
    loaded,
    `${status?.state}:${pending.length}:${awaiting}:${screenAsk || aside}`,
    feed.live,
    active,
    zoom.zoom,
    rowsPlace,
    focus ? isSaid : undefined,
    left?.newest ?? null,
  );
  useKeepLeftPlace(seenKey, sessionId, active, rowsPlace, kept, {
    atEnd: scroll.atEnd,
    newest: last?.id,
    since: scroll.leftAt,
    view: chatView,
    zoom: zoom.zoom,
  });
  const { leaveEnd } = scroll;
  useEarlierNearTop(scroller, list.items[0]?.id, active && loaded && list.more && !loadingEarlier, loadEarlier);
  const liveTurn = working ? list.items.findLast(startsTurn)?.id : undefined;
  const { jumpToEnd } = scroll;
  const watchEnd = useCallback(() => {
    forget();
    jumpToEnd();
  }, [forget, jumpToEnd]);
  const sentNote = useSentPrompts(pending, { ...scroll, jumpToEnd: watchEnd }, liveTurn, setUnfolded);
  useAgentNewsShown(terminalId, active, loaded && feed.caughtUp, watchEnd, scroll.toNewest);
  const toReadyVideo = useVideoReady(agentVideos, scroll.atEnd, rowsPlace, scroll.jumpToEnd);
  const findable = active && focused && !agentOpen;
  const { find, focusKey, focusField } = useChatFind(scroller, rows, rowsPlace, leaveEnd, findable);
  const revealed = find.searching;
  const { view, shown } = useChatRows(rows, kept, revealed);
  const newRow = useMemo(() => (firstNewId ? rowAt(firstNewId, rows, shown) : undefined), [rows, shown, firstNewId]);
  const quotes = usePromptQuotes(list.items, rows, shown, kept, rowsPlace, leaveEnd, providerMeta(provider).short);
  const goFar = useShowOnceLoaded(list.items, quotes.showItem);
  useFindIntent(find, sessionId, active, focusField, feed, goFar);
  const pins = useChatPins(feed, focus ? rows : shown, rowsPlace, kept, leaveEnd, projectName, session);
  usePromptKeys(rowsPlace, findable);
  const { toggle: pin, pinned, arrived } = pins;
  const { openAgent, close: closeAgent, listed } = tray;
  const { showItem } = quotes;
  const showVideo = useCallback(
    (id: string) => {
      closeAgent();
      showItem(id);
    },
    [closeAgent, showItem],
  );
  const videos = useAnswerVideos(feed, projectName, session, active && loaded, showVideo, actions.resolve);
  const scope = useMemo<ConversationScope>(
    () => ({
      ...actions,
      ...quotes,
      projectName,
      terminalId,
      session: { provider, sessionId },
      scroller,
      drafts,
      pin,
      video: videos.actions,
      openAgent: provider === "codex" ? undefined : openAgent,
      onReadIn: find.again,
    }),
    [actions, quotes, projectName, terminalId, provider, sessionId, drafts, pin, videos.actions, openAgent, find.again],
  );
  useChatReader(active && !agentOpen, scroller, session, actions.origin);
  useEffect(() => () => closeChatAudio(scroller), []);
  const stopped = useMemo(() => stoppedAfter(list.items), [list.items]);
  const newestShown = focus ? list.items.findLast(isSaid) : last;
  const latest = useMemo(
    () => (scroll.atEnd ? undefined : newestShown && entryLabel(newestShown)),
    [scroll.atEnd, newestShown],
  );
  const newest = last?.id;
  useTellLimitCard(terminalId, list.loaded && !feed.live, last);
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
    () => ({ live: feed.live, revealed, newest, nextSteps, stopped, rewind, resend, preview, meter, compaction, listed, pinned, arrived, videos: videos.byItem, videosOff: videos.off, agentVideos: agentVideos.byId }),
    [feed.live, revealed, newest, nextSteps, stopped, rewind, resend, preview, meter, compaction, listed, pinned, arrived, videos.byItem, videos.off, agentVideos.byId],
  );
  const lateAsk = useLateAsk(needsYou, busy);
  // Codex reports nothing as a turn dies, so its tab reads as working a few
  // seconds on (codex_turn.rs). The chat already says the turn stopped.
  const died = provider === "codex" && last?.kind === "notice" && noticeKind(last) === "error";
  const workingShown = busy && !died && !lateAsk.asking && !screenAsk;
  const tailShown = pending.length > 0 || awaiting || Boolean(plan) || busy || Boolean(list.error);
  const unstarted = list.items.length === 0 && !live && pending.length === 0;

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
          {find.open && !agentOpen && (
            <ConversationFindBar
              find={find}
              focusKey={focusKey}
              feed={feed}
              goFar={goFar}
              projectName={projectName}
              sessionId={sessionId}
              chats={actions.chats}
              zoom={zoom.zoom}
            />
          )}
          <div className="relative flex min-h-0 flex-1 flex-col">
          {/* Without anchoring off, Chromium would also keep the place when earlier entries go in, moving it twice. */}
          <div
            ref={scrollerRef}
            tabIndex={-1}
            onScroll={scroll.onScroll}
            aria-hidden={agentOpen || undefined}
            className={`min-h-0 flex-1 overflow-y-auto outline-none [overflow-anchor:none] ${agentOpen ? "invisible" : ""}`}
          >
            {!loaded ? (
              <ConversationLoading error={list.error} title="Couldn't load the conversation" zoom={zoom.zoom} />
            ) : unstarted ? (
              <div className={PLACEHOLDER} style={{ zoom: zoom.zoom }}>
                <ConversationStart terminalId={terminalId} agent={provider} active={active} onShowTerminal={onShowTerminal} />
              </div>
            ) : (
              <ConversationRows
                scroller={scroller}
                rows={shown}
                view={view}
                full={rows}
                newRow={newRow}
                left={left}
                zoom={zoom.zoom}
                all={find.searching}
                place={rowsPlace}
                onResize={scroll.onRowsResize}
                pins={pins}
                onMoved={leaveEnd}
                header={<div className={`${COLUMN} pt-4`} style={{ zoom: zoom.zoom }} />}
                earlier={list.more && <ConversationEarlier loading={loadingEarlier} zoom={zoom.zoom} onLoad={loadEarlier} />}
                footer={
                  <div
                    className={`${COLUMN} flex flex-col gap-2.5 pb-6 ${rows.length === 0 ? "" : pending.length > 0 ? "pt-8" : tailShown ? "pt-2.5" : ""}`}
                    style={{ zoom: zoom.zoom }}
                  >
                    <ConversationPendingPrompts
                      terminalId={terminalId}
                      agent={provider}
                      pending={pending}
                      edit={actions.edit}
                      onDismiss={dismissPending}
                      onShowTerminal={onShowTerminal}
                    />
                    {awaiting && !workingShown && <ConversationAwaiting />}
                    {plan && <ConversationPlan id={plan.id} todos={plan.todos} turn={liveTurn} />}
                    {status && workingShown && (
                      <ConversationWorking status={status} agent={provider} activity={activity} tokens={tokens} terminalId={active ? terminalId : undefined} covered={agentOpen} />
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
              {find.open && <ConversationFindMarks find={find} scroller={scroller} />}
              <ConversationSelectionBar scroller={scroller} active={active} />
              <ConversationBackToReading scroller={scroller} />
              <ConversationCommentsPill lifted={!scroll.atEnd} />
              {!scroll.atEnd && (
                <ConversationJumpButton
                  count={scroll.newCount}
                  latest={latest}
                  note={sentNote}
                  onClick={scroll.jumpToEnd}
                  toReadyVideo={toReadyVideo}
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
          {list.loaded && !unstarted && (
            <ConversationAskDock
              terminalId={terminalId}
              agent={providerMeta(provider).short}
              items={list.items}
              reads={needsYou || lateAsk.late || screenAsk || aside}
              late={!needsYou || awaiting || opened}
              since={needsYou ? status.since : null}
              question={waitingOn ?? asked}
              zoom={zoom.zoom}
              away={agentOpen}
              onAsking={lateAsk.onAsking}
              onShowTerminal={onShowTerminal}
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
