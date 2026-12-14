import { useRef, type ReactNode } from "react";
import { Play } from "lucide-react";
import type { AgentSessionRef } from "../../agentSession";
import type { SidebarAgentRow } from "../../sidebarAgents";
import { useSettingsStore } from "../../store/settings";
import { readLastAnswer } from "../../tts/readLastAnswer";
import { useIsReading } from "../../tts/readingTab";
import { ReadingLeft } from "../ReadingLeft";
import { ReadingTabIcon } from "../ReadingTabIcon";
import { ReadingToggle } from "../ReadingToggle";
import { CARD_BUTTON_CLASS, ON_CARD_HOVER_CLASS } from "./boardCardClass";

const SLOT_CLASS = `flex h-5 items-center gap-1 px-1 text-[11px] ${CARD_BUTTON_CLASS}`;
const PLAYER_CLASS = `${SLOT_CLASS} shrink-0 text-[var(--text-muted)] aria-disabled:cursor-default aria-disabled:hover:bg-transparent`;
// Shares the mark's cell, so the slot is as wide as the wider of the two.
const OFFER_CLASS = `peer col-start-1 row-start-1 ${SLOT_CLASS} ${ON_CARD_HOVER_CLASS} text-[var(--text-secondary)]`;

interface BoardCardReadProps {
  projectName: string;
  agent: SidebarAgentRow;
  /** The agent's chat, when it can be read from here. */
  session: AgentSessionRef | null;
  /** The card's state mark and clock. */
  children: ReactNode;
}

/** A card's state mark, which gives way to Read under the pointer once the
 *  agent has a reply to read aloud. While the card's reply is read, it shows
 *  the tab's bars and the time left, and pauses or plays. */
export function BoardCardRead({ projectName, agent, session, children }: BoardCardReadProps) {
  const enabled = useSettingsStore((s) => Boolean(s.ttsEnabled));
  const terminalId = agent.terminalId;
  const reading = useIsReading(terminalId);
  const fetching = useRef(false);
  if (!terminalId) return <>{children}</>;
  if (reading) {
    return (
      <ReadingToggle className={PLAYER_CLASS}>
        <ReadingTabIcon terminalId={terminalId} />
        <ReadingLeft />
      </ReadingToggle>
    );
  }
  if (!enabled || !session || agent.state === "working") return <>{children}</>;
  const read = () => {
    if (fetching.current) return;
    fetching.current = true;
    void readLastAnswer(session, { projectName, terminalId, label: agent.title }).finally(() => {
      fetching.current = false;
    });
  };
  return (
    <span className="grid shrink-0 items-center justify-items-end">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          read();
        }}
        className={OFFER_CLASS}
        aria-label={`Read the reply aloud — ${agent.title}`}
        title="Read the reply aloud"
      >
        <Play size={9} fill="currentColor" strokeWidth={0} />
        Read
      </button>
      <span className="col-start-1 row-start-1 flex group-hover/card:invisible peer-focus-visible:invisible">
        {children}
      </span>
    </span>
  );
}
