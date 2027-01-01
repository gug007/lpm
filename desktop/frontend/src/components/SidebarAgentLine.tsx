import { Archive, Pin, PinOff, Settings2 } from "lucide-react";
import { useRef, type KeyboardEvent, type MouseEvent } from "react";
import { ARCHIVE_AGENT_CHORD } from "../agentArchive";
import { LIMIT_LABEL } from "../agentLimit";
import { limitNote } from "../agentLimitNote";
import { pauseTooltip } from "../agentPause";
import { AGENT_STATE_LABEL } from "../agentStatus";
import { chordLabel } from "../keys";
import { SCHEDULED_NOTE } from "../openAgentLines";
import { agentName, agentNameTone, PINNED_QUIET, type SidebarAgentRow } from "../sidebarAgents";
import { endsWithVideo } from "../sidebarVideo";
import { useTabVideos } from "../store/makingVideos";
import { useTabPlays } from "../store/tabSound";
import { useIsReading } from "../tts/readingTab";
import { archiveBlocked } from "../sidebarSeenAgents";
import { MARK_SLOT } from "./AgentStateIcon";
import { ForkedName } from "./ForkedName";
import { SidebarAgentEnd } from "./SidebarAgentEnd";
import { SidebarReadingControls } from "./SidebarReadingControls";
import { SidebarReadingLead } from "./SidebarReadingLead";
import { SidebarVideoMark } from "./SidebarVideoMark";
import { SidebarVideoTag } from "./SidebarVideoTag";
import { TabSoundBars } from "./TabSoundBars";
import { END_BUTTON_CLASS, stopPointer } from "./sidebarRowClass";
import type { EdgeAgents } from "../sidebarAgentEdges";

// Where the user is, in the only currency the row has left: a wash under it and
// its name at full strength. Every other part of the line is spoken for — the
// name carries the agent's state (and while it works, a gradient the row can't
// recolor), and the end of the line already holds a mark and a clock.
//
// The wash sits between the hover it has to outrank and the `--bg-active` the
// selected project row above it wears, since the two rows touch: at that value
// the pair would read as one block instead of a project and a task inside it.
// It follows the whole line, whose buttons sit over this one.
const ACTIVE_CLASS =
  "bg-[var(--text-primary)]/8 text-[var(--text-primary)] group-hover/agent:bg-[var(--text-primary)]/14 data-[linked]:bg-[var(--text-primary)]/14";
const RESTING_CLASS =
  "text-[var(--text-muted)] group-hover/agent:bg-[var(--bg-hover)] group-hover/agent:text-[var(--text-primary)] data-[linked]:bg-[var(--bg-hover)] data-[linked]:text-[var(--text-primary)]";

// While its settings are open, the row stays as it looks under the pointer.
const OPEN_CLASS = "bg-[var(--bg-hover)] text-[var(--text-primary)]";

// The row's buttons take the place of its mark and clock while it is hovered,
// focused or has its settings open, so the name never shifts to make room.
const END_CLASS =
  "pointer-events-none absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-px opacity-0 transition-opacity group-hover/agent:pointer-events-auto group-hover/agent:opacity-100 group-focus-within/agent:pointer-events-auto group-focus-within/agent:opacity-100 group-data-[open=true]/agent:pointer-events-auto group-data-[open=true]/agent:opacity-100";
const END_BUTTON_OPEN = "bg-[var(--bg-active)] text-[var(--text-primary)]";
const GIVES_WAY =
  "group-hover/agent:invisible group-focus-within/agent:invisible group-data-[open=true]/agent:invisible";
// Pause and Stop come in ahead of the row's own buttons, so a row being read
// gives up more of its name while they show.
const READING_NAME_CLASS =
  "group-hover/agent:pr-11 group-focus-within/agent:pr-11 group-data-[open=true]/agent:pr-11";

interface SidebarAgentLineProps {
  agent: SidebarAgentRow;
  /** Who the tooltip says the agent works for. */
  where: string;
  lead: string;
  active: boolean;
  /** Set when this line should light the end of the list once it scrolls away. */
  edgeAgents?: EdgeAgents;
  onOpen: () => void;
  onMenu: (at: { x: number; y: number }) => void;
  /** Absent for a row that can't be archived yet. `viaKeyboard` asks for focus
   *  to move on to the next row. */
  onArchive?: (viaKeyboard: boolean) => void;
  /** Opens the sidebar's agent settings beside this row. */
  onSettings?: (at: { anchor: HTMLElement; trigger: HTMLElement }) => void;
  /** Present on a quiet pinned tab, whose row has nothing to archive. */
  onUnpin?: (at: { x: number; y: number }) => void;
  settingsOpen?: boolean;
}

/** One task under a project: the tab it runs in by name, colored by what it is
 *  doing, a check once it lands, and how long it took. A finish the user has
 *  already opened stays, muted, until it is archived. */
export function SidebarAgentLine({
  agent,
  where,
  lead,
  active,
  edgeAgents,
  onOpen,
  onMenu,
  onArchive,
  onSettings,
  onUnpin,
  settingsOpen = false,
}: SidebarAgentLineProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const seen = agent.seenAt !== undefined;
  // With a settings button beside it, Archive shows on every row and says why
  // it waits, so each button keeps one place from row to row.
  const showsArchive = onArchive !== undefined || onSettings !== undefined || onUnpin !== undefined;
  // A pinned tab with nothing to say stays listed, and its pin, where a mark
  // and a clock would be, is what says why.
  const quiet = agent.quiet && PINNED_QUIET[agent.quiet];
  const reading = useIsReading(agent.terminalId);
  const plays = useTabPlays(agent.terminalId);
  // The videos made from this tab: their mark takes the empty slot before the
  // name.
  const videos = useTabVideos(agent.terminalId);
  const hasEnd = showsArchive || reading;
  const givesWay = hasEnd ? GIVES_WAY : undefined;
  const limit = agent.state === "error" ? agent.limit : undefined;
  const state = limit ? LIMIT_LABEL : `${AGENT_STATE_LABEL[agent.state]}${seen ? ", seen" : ""}`;
  const note = limit ? limitNote(limit, Date.now()) : agent.scheduled ? SCHEDULED_NOTE : "";
  const title = agent.pause
    ? pauseTooltip(agent.pause, agent.since, `${agent.provider} in ${where}`, agent.provider)
    : `${quiet ? quiet.title : state} — ${agent.provider} in ${where}${note && `\n${note}`}`;
  const onKeyDown = (e: KeyboardEvent) => {
    if (!onArchive || (e.key !== "Delete" && e.key !== "Backspace")) return;
    e.preventDefault();
    e.stopPropagation();
    onArchive(true);
  };
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onMenu({ x: e.clientX, y: e.clientY });
  };
  return (
    <div ref={rowRef} className="group/agent relative" data-open={settingsOpen || undefined}>
      <button
        data-agent-row={agent.key}
        data-edge-agent={edgeAgents}
        onClick={onOpen}
        onContextMenu={onContextMenu}
        onKeyDown={onKeyDown}
        onPointerDown={stopPointer}
        // Padding + mark + gap add up to the project row's own text offset,
        // so a task's name sits directly under the project's.
        className={`flex w-full select-none items-center gap-2 rounded-md py-1 pr-3 text-left text-[12px] outline-none transition-colors ${lead} ${
          active ? ACTIVE_CLASS : settingsOpen ? OPEN_CLASS : RESTING_CLASS
        }`}
        title={title}
      >
        <span className={MARK_SLOT} />
        {/* The name is the state: it shimmers while the work runs, pulses
            amber while it waits on the user and turns blue when it lands, the
            same way the tab it runs in does. Only this row shimmers — the
            project name above leaves the working state to it. Paused, it holds
            still. Once seen, it reads as the rest of the list does. */}
        <span className={`flex min-w-0 flex-1 items-center ${reading ? READING_NAME_CLASS : ""}`}>
          {agent.fork ? (
            <ForkedName n={agent.fork} className={agentNameTone(agent)}>
              <span className="min-w-0 truncate">{agentName(agent)}</span>
            </ForkedName>
          ) : (
            <span className={`min-w-0 truncate ${agentNameTone(agent)}`}>{agentName(agent)}</span>
          )}
        </span>
        {/* A tab running more than one agent says so rather than quietly
            showing the loudest of them: the line is the tab, and this is how
            many others are in there with it. */}
        {agent.shared.length > 0 && (
          <span
            className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]"
            title={`${agent.shared.length + 1} agents in this tab`}
          >
            +{agent.shared.length}
          </span>
        )}
        {videos.length > 0 && endsWithVideo(agent) ? (
          // As wide as the buttons need, however short its time is.
          <SidebarVideoTag videos={videos} className={`min-w-7 ${givesWay ?? ""}`} />
        ) : quiet && !agent.pause ? (
          // As wide as a mark with no clock, so the buttons still clear the name.
          <span
            className={`flex min-w-7 shrink-0 items-center justify-end gap-1.5 text-[var(--text-muted)] ${givesWay ?? ""}`}
          >
            {quiet.tag && <span className="text-[10.5px]">{quiet.tag}</span>}
            <span data-pinned-mark="" aria-hidden="true" className="flex items-center">
              <Pin size={11} />
            </span>
          </span>
        ) : (
          <SidebarAgentEnd agent={agent} className={givesWay} />
        )}
      </button>
      {reading && agent.terminalId ? (
        <SidebarReadingLead terminalId={agent.terminalId} lead={lead} />
      ) : (
        (plays || videos.length > 0) && (
          <span className={`pointer-events-none absolute inset-y-0 left-0 flex items-center ${lead}`}>
            {plays ? <TabSoundBars /> : <SidebarVideoMark videos={videos} onContextMenu={onContextMenu} />}
          </span>
        )
      )}
      {hasEnd && (
        <div className={END_CLASS}>
          {reading && <SidebarReadingControls />}
          {onSettings && (
            <button
              type="button"
              data-agent-settings=""
              onClick={(e) => {
                e.stopPropagation();
                if (rowRef.current) onSettings({ anchor: rowRef.current, trigger: e.currentTarget });
              }}
              onPointerDown={stopPointer}
              className={`${END_BUTTON_CLASS} ${settingsOpen ? END_BUTTON_OPEN : ""}`}
              aria-label={`Agent settings for ${agent.title}`}
              aria-haspopup="dialog"
              aria-expanded={settingsOpen}
              title="Agent settings"
            >
              <Settings2 size={12} />
            </button>
          )}
          {showsArchive && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (onUnpin) onUnpin({ x: e.clientX, y: e.clientY });
                else onArchive?.(false);
              }}
              onPointerDown={stopPointer}
              className={END_BUTTON_CLASS}
              aria-disabled={onUnpin || onArchive ? undefined : true}
              aria-label={`${onUnpin ? "Unpin" : "Archive"} ${agent.title}`}
              title={
                onUnpin ? "Unpin tab" : onArchive ? `Archive (${chordLabel(ARCHIVE_AGENT_CHORD)})` : archiveBlocked(agent)
              }
            >
              {onUnpin ? <PinOff size={12} /> : <Archive size={12} />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
