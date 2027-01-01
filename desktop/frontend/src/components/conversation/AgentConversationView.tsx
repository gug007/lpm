import { useMemo, useRef, useState } from "react";
import type { AgentSessionRef } from "../../agentSession";
import { providerMeta } from "../../agentStatus";
import type { ComposerValue } from "../../composerValue";
import type { TrayAgent } from "../../conversation/agentsTray";
import { conversationRows } from "../../conversation/rows";
import { useConversationFeed } from "../../conversation/useConversationFeed";
import { useChatReader } from "../../tts/chatReading";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { useToday } from "../../hooks/useToday";
import { ConversationAgentBar } from "./ConversationAgentBar";
import { ConversationAgentStatus } from "./ConversationAgentStatus";
import { ConversationEarlier } from "./ConversationEarlier";
import { ConversationFindBar } from "./ConversationFindBar";
import { ConversationFindMarks } from "./ConversationFindMarks";
import { ConversationSelectionBar } from "./ConversationSelectionBar";
import { ConversationLoading } from "./ConversationLoading";
import { ConversationRows, type ConversationRowsPlace } from "./ConversationRows";
import { ConversationStateProvider } from "./ConversationStateProvider";
import {
  COLUMN,
  ConversationScopeContext,
  type ConversationActions,
  type ConversationScope,
  type ConversationState,
} from "./conversationScope";
import { useChatFind } from "./useChatFind";
import { usePromptKeys } from "./usePromptKeys";
import { usePromptQuotes } from "./usePromptQuotes";
import { useChatRows, useChatViewPicked } from "./useChatRows";
import { useConversationScroll } from "./useConversationScroll";
import { useEarlierNearTop } from "./useEarlierNearTop";
import { useShowOnceLoaded } from "./useShowOnceLoaded";
import { COLLAPSE_CHAT_CHORD, KeptFolds } from "./keptFolds";
import { ConversationKeptContext } from "./useKept";

interface AgentConversationViewProps {
  projectName: string;
  /** The tab's session, the one that sent the agent off. */
  session: AgentSessionRef;
  agent: TrayAgent;
  active: boolean;
  /** In the focused pane, where ⌘F finds in the chat. */
  focused: boolean;
  zoom: number;
  actions: ConversationActions;
  onBack: () => void;
}

const NONE = new Map<string, number>();

// The chat of one agent Claude sent off, read from the agent's own transcript
// over the tab's: what Claude asked it, each step it took and what it found.
export function AgentConversationView({
  projectName,
  session,
  agent,
  active,
  focused,
  zoom,
  actions,
  onBack,
}: AgentConversationViewProps) {
  const working = agent.state === "working";
  const { provider, sessionId, forkedFrom } = session;
  const shown = useMemo<AgentSessionRef>(
    () => ({ provider, sessionId, forkedFrom, agent: agent.id }),
    [provider, sessionId, forkedFrom, agent.id],
  );
  const feed = useConversationFeed(projectName, shown, { active, live: working });
  const { list, live, loadingEarlier, loadEarlier } = feed;
  const today = useToday();
  const rows = useMemo(() => conversationRows(list.items, working, { now: today }), [list.items, working, today]);
  const scroller = useRef<HTMLDivElement>(null);
  const rowsPlace = useRef<ConversationRowsPlace | null>(null);
  const [kept] = useState(() => new KeptFolds());
  useKeyboardShortcut(COLLAPSE_CHAT_CHORD, () => kept.shut(), active && focused);
  const [drafts] = useState(() => new Map<string, ComposerValue>());
  const scroll = useConversationScroll(scroller, "", list.items, list.loaded, agent.state, live, active, zoom, rowsPlace);
  const { find, focusKey } = useChatFind(scroller, rows, rowsPlace, scroll.leaveEnd, active && focused);
  usePromptKeys(rowsPlace, active && focused);
  useChatReader(active, scroller, null, actions.origin);
  const revealed = find.searching;
  const { view, shown: shownRows } = useChatRows(rows, kept, revealed);
  useChatViewPicked(kept, rowsPlace);
  const { showItem } = usePromptQuotes(list.items, rows, shownRows, kept, rowsPlace, scroll.leaveEnd, "");
  const goFar = useShowOnceLoaded(list.items, showItem);
  useEarlierNearTop(scroller, list.items[0]?.id, active && list.loaded && list.more && !loadingEarlier, loadEarlier);
  const scope = useMemo<ConversationScope>(
    () => ({
      ...actions,
      fork: undefined,
      forkCopy: undefined,
      askAside: undefined,
      openAgent: undefined,
      accounts: undefined,
      continueIn: undefined,
      projectName,
      session: shown,
      scroller,
      drafts,
      onReadIn: find.again,
    }),
    [actions, projectName, shown, drafts, find.again],
  );
  const newest = list.items[list.items.length - 1]?.id;
  const state = useMemo<ConversationState>(() => ({ live: working, revealed, newest, stopped: NONE }), [working, revealed, newest]);

  return (
    <ConversationScopeContext.Provider value={scope}>
      <ConversationKeptContext.Provider value={kept}>
        <ConversationStateProvider value={state}>
          <div className="absolute inset-0 flex flex-col bg-[var(--terminal-bg)]">
            <ConversationAgentBar agent={agent} onBack={onBack} />
            {find.open && (
              <ConversationFindBar
                find={find}
                focusKey={focusKey}
                feed={feed}
                goFar={goFar}
                projectName={projectName}
                sessionId={sessionId}
                chats={undefined}
                zoom={zoom}
              />
            )}
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div
                ref={scroller}
                tabIndex={-1}
                onScroll={scroll.onScroll}
                className="min-h-0 flex-1 overflow-y-auto outline-none [overflow-anchor:none]"
              >
                {!list.loaded ? (
                  <ConversationLoading error={list.error} title="Couldn't load this agent's chat" zoom={zoom} />
                ) : (
                  <ConversationRows
                    scroller={scroller}
                    rows={shownRows}
                    view={view}
                    full={rows}
                    zoom={zoom}
                    all={revealed}
                    place={rowsPlace}
                    onResize={scroll.onRowsResize}
                    onMoved={scroll.leaveEnd}
                    header={<div className={`${COLUMN} pt-4`} style={{ zoom }} />}
                    earlier={list.more && <ConversationEarlier loading={loadingEarlier} zoom={zoom} onLoad={loadEarlier} />}
                    footer={
                      <div className={`${COLUMN} flex flex-col pb-6 pt-2.5`} style={{ zoom }}>
                        <ConversationAgentStatus agent={agent} main={providerMeta(provider).short} />
                        {list.error && <p className="text-xs text-[var(--accent-red-text)]">{list.error}</p>}
                      </div>
                    }
                  />
                )}
              </div>
              {find.open && <ConversationFindMarks find={find} scroller={scroller} />}
              <ConversationSelectionBar scroller={scroller} active={active} />
            </div>
          </div>
        </ConversationStateProvider>
      </ConversationKeptContext.Provider>
    </ConversationScopeContext.Provider>
  );
}
