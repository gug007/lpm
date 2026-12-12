import { useState, type CSSProperties } from "react";
import { openBoardCardFull, openBoardChat } from "../../boardChat";
import { Fragment } from "react";
import { hasAgent, stepCard, type BoardCard as Card, type BoardScope } from "../../boardModel";
import { useBoardCardView } from "../../hooks/useBoardCardLayout";
import { useBoardCardPollers } from "../../hooks/useBoardCardPollers";
import { useBoardCards } from "../../hooks/useBoardCards";
import { useBoardHoverLink } from "../../hooks/useBoardHoverLink";
import { useBoardRowStats } from "../../hooks/useBoardRowStats";
import { useAppStore } from "../../store/app";
import { useBoard } from "../../store/board";
import type { ProjectInfo } from "../../types";
import { GlobalPageHeader } from "../GlobalPageHeader";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { SegmentedControl } from "../ui/SegmentedControl";
import { BoardCard } from "./BoardCard";
import { BoardCardLayoutDialog } from "./BoardCardLayoutDialog";
import { BoardChatFrame } from "./BoardChatFrame";
import { BoardQuietCard } from "./BoardQuietCard";
import { BoardSection } from "./BoardSection";
import { BoardViewMenu } from "./BoardViewMenu";

// Under an open chat the cards are out of sight, and caught up once it closes.
const NO_CARDS: Card[] = [];
const NO_DRAG = { "--app-draggable": "no-drag" } as CSSProperties;

/** This project and its copies, or every project, as the sidebar lists them:
 *  a card each, under its folder and its original. One with an agent is named
 *  in the colour of its state, with its last output, a way to answer it and its
 *  chat a click away; a copy drags among its siblings. */
export function BoardView() {
  const { sections, cards, family, scope } = useBoardCards();
  const projects = useAppStore((s) => s.projects);
  const selectProject = useAppStore((s) => s.selectProject);
  const chat = useBoard((s) => s.chat);
  const setScope = useBoard((s) => s.setScope);
  const closeChat = useBoard((s) => s.closeChat);
  const view = useBoardCardView();
  const [customizing, setCustomizing] = useState(false);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useBoardHoverLink(chat === null);
  useBoardRowStats(chat ? NO_CARDS : cards, view.row);
  useBoardCardPollers(chat ? NO_CARDS : cards, view.row);

  const labelOf = (p: ProjectInfo) => displayNameForProjectName(p.name, projects);
  const working = cards.filter(hasAgent);
  const scopeOptions = [
    { value: "project" as BoardScope, label: family ? labelOf(family) : "This project", disabled: !family },
    { value: "all" as BoardScope, label: "All projects" },
  ];

  // A tab restored on opening can report under a new key; the chat stays with
  // its tab, else its project.
  const chatCard = chat
    ? (cards.find((c) => c.key === chat.key) ??
      cards.find((c) => c.project.name === chat.project && c.agent?.terminalId === chat.terminalId) ??
      cards.find((c) => c.project.name === chat.project))
    : undefined;
  const step = (by: 1 | -1) => {
    const next = stepCard(working, chatCard?.key ?? null, by);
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
              <SegmentedControl compact value={scope} options={scopeOptions} onChange={setScope} ariaLabel="Which projects" />
              <BoardViewMenu onCustomize={() => setCustomizing(true)} />
            </div>
          }
        />
      </div>
      <div ref={setScroller} className="-mx-2 mt-4 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {sections.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-[12.5px] text-[var(--text-muted)]">No projects</div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] items-start gap-x-3 gap-y-4">
            {sections.map((section, i) => (
              <Fragment key={section.key}>
                {section.folder && section.folder.id !== sections[i - 1]?.folder?.id && (
                  <h2 className="col-span-full -mb-2 mt-2 truncate px-1 text-[13px] font-semibold text-[var(--text-secondary)] first:mt-0">
                    {section.folder.name}
                  </h2>
                )}
                <BoardSection
                  section={section}
                  title={labelOf(section.cards[0].project)}
                  renderCard={(card) =>
                    hasAgent(card) ? (
                      <BoardCard card={card} projectLabel={labelOf(card.project)} view={view} scroller={scroller} />
                    ) : (
                      <BoardQuietCard card={card} projectLabel={labelOf(card.project)} view={view} />
                    )
                  }
                />
              </Fragment>
            ))}
          </div>
        )}
      </div>
      {customizing && !chat && (
        <BoardCardLayoutDialog
          sample={working[0] ?? cards[0]}
          projectLabel={(working[0] ?? cards[0]) ? labelOf((working[0] ?? cards[0]).project) : ""}
          onClose={() => setCustomizing(false)}
        />
      )}
      {chat && (
        <BoardChatFrame
          position={chatCard ? working.findIndex((c) => c.key === chatCard.key) : -1}
          count={working.length}
          title={chatCard?.agent?.title ?? displayNameForProjectName(chat.project, projects)}
          onStep={step}
          onClose={closeChat}
          onOpenFull={openFull}
        />
      )}
    </div>
  );
}
