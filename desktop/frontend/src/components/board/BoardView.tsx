import { useMemo, useState, type CSSProperties } from "react";
import { openBoardCardFull, openBoardChat } from "../../boardChat";
import { shownCards, withLaneDetails, type BoardLayout } from "../../boardLanes";
import { stepCard, type BoardCard as Card, type BoardScope } from "../../boardModel";
import { useBoardCardView } from "../../hooks/useBoardCardLayout";
import { useBoardCardPollers } from "../../hooks/useBoardCardPollers";
import { useBoardCards } from "../../hooks/useBoardCards";
import { useBoardHoverLink } from "../../hooks/useBoardHoverLink";
import { useBoardLanes } from "../../hooks/useBoardLanes";
import { useBoardRowStats } from "../../hooks/useBoardRowStats";
import { useBoardUpNext } from "../../hooks/useBoardUpNext";
import { useAppStore } from "../../store/app";
import { useBoard } from "../../store/board";
import type { ProjectInfo } from "../../types";
import { GlobalPageHeader } from "../GlobalPageHeader";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { SegmentedControl } from "../ui/SegmentedControl";
import { BoardCard } from "./BoardCard";
import { BoardCardLayoutDialog } from "./BoardCardLayoutDialog";
import { BoardChatFrame } from "./BoardChatFrame";
import { BoardLanes } from "./BoardLanes";
import { BoardViewMenu } from "./BoardViewMenu";

// Under an open chat the cards are out of sight, and caught up once it closes.
const NO_CARDS: Card[] = [];
const NO_DRAG = { "--app-draggable": "no-drag" } as CSSProperties;
const LAYOUT_OPTIONS: { value: BoardLayout; label: string }[] = [
  { value: "grid", label: "Grid" },
  { value: "lanes", label: "Lanes" },
];

/** Every agent in this project's copies, or in all projects, as cards: each
 *  named in the colour of its state, an idle one dimmed in its place, with its
 *  last output and a way to answer it, and its chat a click away. */
export function BoardView() {
  const { cards, elsewhere, family, scope } = useBoardCards();
  const projects = useAppStore((s) => s.projects);
  const selectProject = useAppStore((s) => s.selectProject);
  const chat = useBoard((s) => s.chat);
  const setScope = useBoard((s) => s.setScope);
  const layout = useBoard((s) => s.layout);
  const setLayout = useBoard((s) => s.setLayout);
  const folded = useBoard((s) => s.folded);
  const closeChat = useBoard((s) => s.closeChat);
  const view = useBoardCardView();
  const [customizing, setCustomizing] = useState(false);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useBoardHoverLink(chat === null);
  const lanesOn = layout === "lanes";
  const lanes = useBoardLanes(cards, lanesOn);
  const upNext = useBoardUpNext(cards, family, scope);
  // A tab restored on opening can report under a new key; the chat stays with
  // its tab, else its project.
  const chatCard = chat
    ? (cards.find((c) => c.key === chat.key) ??
      cards.find((c) => c.project.name === chat.project && c.agent.terminalId === chat.terminalId) ??
      cards.find((c) => c.project.name === chat.project))
    : undefined;
  // In lanes, cards step in the order the lanes show them.
  const ordered = useMemo(
    () => (lanesOn ? shownCards(lanes, folded, chatCard) : cards),
    [lanesOn, lanes, folded, chatCard, cards],
  );
  // Lanes place a finished card by its pull request, so they look it up
  // whatever the cards show.
  const fetched = useMemo(() => (lanesOn ? withLaneDetails(view.row) : view.row), [lanesOn, view.row]);
  useBoardRowStats(chat ? NO_CARDS : cards, fetched);
  useBoardCardPollers(chat ? NO_CARDS : cards, fetched);

  const labelOf = (p: ProjectInfo) => displayNameForProjectName(p.name, projects);
  const nobody = `No agents ${family && scope === "project" ? `in ${labelOf(family)} or its copies` : "right now"}`;
  const scopeOptions = [
    { value: "project" as BoardScope, label: family ? labelOf(family) : "This project", disabled: !family },
    { value: "all" as BoardScope, label: "All projects" },
  ];

  const step = (by: 1 | -1) => {
    const next = stepCard(ordered, chatCard?.key ?? null, by);
    if (next) void openBoardChat(next);
  };
  const openFull = () => {
    if (chatCard) void openBoardCardFull(chatCard);
    else if (chat) selectProject(chat.project);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={chat ? "invisible" : undefined}>
        <GlobalPageHeader
          wide
          title="Board"
          actions={
            <div className="flex items-center gap-2" style={NO_DRAG}>
              <SegmentedControl compact value={layout} options={LAYOUT_OPTIONS} onChange={setLayout} ariaLabel="Layout" />
              <SegmentedControl compact value={scope} options={scopeOptions} onChange={setScope} ariaLabel="Which projects" />
              <BoardViewMenu onCustomize={() => setCustomizing(true)} />
            </div>
          }
        />
      </div>
      <div ref={setScroller} className={`-mx-2 mt-4 min-h-0 flex-1 overflow-auto px-2 pb-2 ${lanesOn ? "scroll-pt-11" : ""}`}>
        {cards.length === 0 && !lanesOn ? (
          <div className="flex h-40 items-center justify-center text-[12.5px] text-[var(--text-muted)]">{nobody}</div>
        ) : (
          <>
            {elsewhere && (
              <p className="mb-3 mt-1 px-1 text-[12.5px] text-[var(--text-muted)]">
                {nobody}. These agents are in your other projects:
              </p>
            )}
            {lanesOn ? (
              <BoardLanes lanes={lanes} upNext={upNext} labelOf={labelOf} view={view} scroller={scroller} />
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] items-start gap-3">
                {cards.map((card) => (
                  <BoardCard key={card.key} card={card} projectLabel={labelOf(card.project)} view={view} scroller={scroller} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {customizing && !chat && (
        <BoardCardLayoutDialog
          sample={cards[0]}
          projectLabel={cards[0] ? labelOf(cards[0].project) : ""}
          onClose={() => setCustomizing(false)}
        />
      )}
      {chat && (
        <BoardChatFrame
          position={chatCard ? ordered.indexOf(chatCard) : -1}
          count={ordered.length}
          title={chatCard?.agent.title ?? displayNameForProjectName(chat.project, projects)}
          onStep={step}
          onClose={closeChat}
          onOpenFull={openFull}
        />
      )}
    </div>
  );
}
