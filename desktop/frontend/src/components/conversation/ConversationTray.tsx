import { useState, type KeyboardEvent } from "react";
import { shownAgents, trayKind, traySince, trayTally, type TrayAgent } from "../../conversation/agentsTray";
import { COLUMN, SURFACE } from "./conversationScope";
import { ConversationTrayFold } from "./ConversationTrayFold";
import { ConversationTrayMain } from "./ConversationTrayMain";
import { ConversationTrayRow } from "./ConversationTrayRow";

const MORE =
  "flex h-[22px] w-full items-center pl-8 pr-3 text-left text-xs text-[var(--accent-blue-text)] outline-none hover:underline focus-visible:underline";

interface ConversationTrayProps {
  agents: TrayAgent[];
  /** The agent whose own chat shows, or null for main. */
  open: string | null;
  folded: boolean;
  /** What main, Claude itself, is at: "Waiting on 3 agents". Left out where the
   *  chat's own line over the list says it. */
  mainStep?: string;
  zoom: number;
  onOpen: (id: string) => void;
  /** Back to main's chat. */
  onMain: () => void;
  onFold: (folded: boolean) => void;
  /** Esc on main: back to the composer. */
  onLeave: () => void;
}

// The agents Claude sent off, on a card over the composer while any is out:
// main's line on top, as the terminal lists it, with how many work and are
// back at its end, then a line each, like the agents' card. A line opens that
// agent's own chat, main's goes back, and the card folds down to one line. In a
// short pane it scrolls, down to main's line, before a question under it does.
export function ConversationTray({ agents, open, folded, mainStep, zoom, onOpen, onMain, onFold, onLeave }: ConversationTrayProps) {
  const [all, setAll] = useState(false);
  const since = traySince(agents);
  const shown = shownAgents(agents, open, all);
  const hidden = agents.filter((agent) => !shown.includes(agent));
  const tokens = agents.some((agent) => agent.item.agent?.tokens !== undefined);
  const shared = trayKind(agents);
  const tally = trayTally(agents);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const lines = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-tray-line]"));
    const at = lines.indexOf(document.activeElement as HTMLElement);
    const focus = (index: number) => lines[Math.max(0, Math.min(lines.length - 1, index))]?.focus();
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
        focus(at + (event.key === "ArrowDown" ? 1 : -1));
        break;
      case "ArrowLeft":
      case "ArrowRight":
        onFold(event.key === "ArrowLeft");
        break;
      case "Escape":
        if (open) onMain();
        else onLeave();
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div role="group" aria-label="Agents" onKeyDown={onKeyDown} className={`${COLUMN} flex min-h-10 shrink-[9999] flex-col pb-1.5 pt-1`} style={{ zoom }}>
      <div className={`@container min-h-0 overflow-y-auto rounded-xl py-[3px] ${SURFACE}`}>
        {folded ? (
          <ConversationTrayFold
            agents={agents}
            open={agents.find((agent) => agent.id === open) ?? null}
            since={since}
            onUnfold={() => onFold(false)}
          />
        ) : (
          <>
            <ConversationTrayMain
              step={mainStep}
              tally={tally}
              since={since}
              current={open === null}
              onMain={onMain}
              onFold={() => onFold(true)}
            />
            {shown.map((agent) => (
              <ConversationTrayRow
                key={agent.id}
                agent={agent}
                current={agent.id === open}
                shared={shared}
                tokens={tokens}
                onOpen={onOpen}
              />
            ))}
            {hidden.length > 0 && (
              <button
                type="button"
                data-tray-line
                onClick={() => setAll(true)}
                className={MORE}
              >
                Show {hidden.length} more{hidden.every((agent) => agent.state === "back") ? " (back)" : ""}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
