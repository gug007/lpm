import { lazy, Suspense, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { runAgentTabAction } from "../../agentTabAction";
import { openBoardChat } from "../../boardChat";
import type { BoardCard } from "../../boardModel";
import { AgentRowMenu } from "../AgentRowMenu";

const SidebarAgentSettings = lazy(() =>
  import("../SidebarAgentSettings").then((m) => ({ default: m.SidebarAgentSettings })),
);

interface BoardCardMenu {
  onContextMenu: (e: MouseEvent<HTMLElement>) => void;
  /** Drawn beside the card, so its clicks aren't the card's. */
  menu: ReactNode;
}

/** A card's right-click menu, the one its agent has in the sidebar. Out of the
 *  card in the page, as a press inside a card picks it up. */
export function useBoardCardMenu(card: BoardCard, cardRef: RefObject<HTMLElement | null>): BoardCardMenu {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [settings, setSettings] = useState(false);
  const { agent, project } = card;

  const onContextMenu = (e: MouseEvent<HTMLElement>) => {
    const target = e.target as Element;
    // A field keeps its own menu, and so does what the chat or a dialog opened.
    if (e.defaultPrevented || !e.currentTarget.contains(target)) return;
    if (target.closest("input, textarea, [contenteditable]")) return;
    e.preventDefault();
    setAt({ x: e.clientX, y: e.clientY });
  };

  const menu = (
    <>
      {at &&
        createPortal(
          <AgentRowMenu
            x={at.x}
            y={at.y}
            projectName={project.name}
            agent={agent}
            onOpen={() => void openBoardChat(card)}
            onAction={(action) => runAgentTabAction(project.name, agent, action, at)}
            onSettings={() => setSettings(true)}
            onClose={() => setAt(null)}
          />,
          document.body,
        )}
      {settings &&
        cardRef.current &&
        createPortal(
          <Suspense fallback={null}>
            <SidebarAgentSettings
              projectName={project.name}
              agent={agent}
              anchor={cardRef.current}
              trigger={null}
              onClose={() => setSettings(false)}
            />
          </Suspense>,
          document.body,
        )}
    </>
  );
  return { onContextMenu, menu };
}
