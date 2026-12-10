import { useMemo, type CSSProperties } from "react";
import { openBoardCardFull, openBoardChat } from "../../boardChat";
import { stepCard, type BoardGroup, type BoardScope } from "../../boardModel";
import { useBoardCards } from "../../hooks/useBoardCards";
import { useBoardHoverLink } from "../../hooks/useBoardHoverLink";
import { useAppStore } from "../../store/app";
import { useBoard } from "../../store/board";
import type { ProjectInfo } from "../../types";
import { GlobalPageHeader } from "../GlobalPageHeader";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { SegmentedControl } from "../ui/SegmentedControl";
import { BoardCard } from "./BoardCard";
import { BoardChatFrame } from "./BoardChatFrame";
import { BoardIdleFold } from "./BoardIdleFold";
import { BoardViewMenu } from "./BoardViewMenu";

const SORT_OPTIONS = [
  {
    value: "status" as const,
    label: "By status",
    tooltip: "What needs you first, then problems, then what just finished",
  },
  { value: "manual" as const, label: "Manual", tooltip: "In the sidebar's order" },
];

const NO_DRAG = { "--app-draggable": "no-drag" } as CSSProperties;

/** Every agent at work in this project's copies, or in all projects, as cards:
 *  each named in the colour of its state, with its last output and a way to
 *  answer it, and its chat a click away. */
export function BoardView() {
  const { cards, idle, family, scope } = useBoardCards();
  const projects = useAppStore((s) => s.projects);
  const selectProject = useAppStore((s) => s.selectProject);
  const sort = useBoard((s) => s.sort);
  const chat = useBoard((s) => s.chat);
  const setScope = useBoard((s) => s.setScope);
  const setSort = useBoard((s) => s.setSort);
  const closeChat = useBoard((s) => s.closeChat);
  useBoardHoverLink(chat === null);

  const labelOf = (p: ProjectInfo) => displayNameForProjectName(p.name, projects);
  const counts = useMemo(() => {
    const out: Partial<Record<BoardGroup, number>> = {};
    for (const card of cards) out[card.group] = (out[card.group] ?? 0) + 1;
    return out;
  }, [cards]);
  const scopeOptions = [
    { value: "project" as BoardScope, label: family ? labelOf(family) : "This project", disabled: !family },
    { value: "all" as BoardScope, label: "All projects" },
  ];

  // A tab restored on opening can report under a new key; the chat stays with
  // its tab, else its project.
  const chatCard = chat
    ? (cards.find((c) => c.key === chat.key) ??
      cards.find((c) => c.project.name === chat.project && c.agent.terminalId === chat.terminalId) ??
      cards.find((c) => c.project.name === chat.project))
    : undefined;
  const step = (by: 1 | -1) => {
    const next = stepCard(cards, chatCard?.key ?? null, by);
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
              <SegmentedControl value={scope} options={scopeOptions} onChange={setScope} ariaLabel="Which projects" />
              <SegmentedControl value={sort} options={SORT_OPTIONS} onChange={setSort} ariaLabel="Order" />
              <BoardViewMenu counts={counts} />
            </div>
          }
        />
      </div>
      <div className="-mx-2 mt-4 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {cards.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-[12.5px] text-[var(--text-muted)]">
            No agents at work {family && scope === "project" ? `in ${labelOf(family)} or its copies` : "right now"}
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] items-start gap-3">
            {cards.map((card) => (
              <BoardCard key={card.key} card={card} projectLabel={labelOf(card.project)} />
            ))}
          </div>
        )}
        <BoardIdleFold projects={idle} labelOf={labelOf} onOpen={selectProject} />
      </div>
      {chat && (
        <BoardChatFrame
          position={chatCard ? cards.indexOf(chatCard) : -1}
          count={cards.length}
          title={chatCard?.agent.title ?? displayNameForProjectName(chat.project, projects)}
          onStep={step}
          onClose={closeChat}
          onOpenFull={openFull}
        />
      )}
    </div>
  );
}
