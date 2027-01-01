import { computeProjectStatus, rowNameClass } from "../agentStatus";
import type { SidebarAgentRow } from "../sidebarAgents";
import type { ProjectInfo } from "../types";
import type { ProjectWindow } from "../windowFocus";
import { projectDisplayName } from "./ProjectNameDisplay";
import { RowMenuButton } from "./RowMenuButton";
import { SidebarAgentChevron } from "./SidebarAgentChevron";
import { SidebarAgentSummary } from "./SidebarAgentSummary";
import { SidebarSendLaterMark } from "./SidebarSendLaterMark";
import { SidebarWindowMark } from "./SidebarWindowMark";
import { projectNoteLine } from "./projectNoteLine";
import { SidebarRowExtraLines } from "./SidebarRowExtraLines";
import { SidebarRowVideos } from "./SidebarRowVideos";
import { SidebarRowName } from "./SidebarRowName";
import { SidebarRowSide } from "./SidebarRowSide";
import { SidebarRowLinks } from "./SidebarRowLinks";
import { useAtPlanLimit } from "../hooks/useAtPlanLimit";
import { useRowDataOf } from "../hooks/useRowDataOf";
import { useSidebarRowLayout } from "../hooks/useSidebarRowLayout";
import { rowLines } from "../sidebarRowDetails";
import { WorkStatusMark } from "./WorkStatusMark";
import { SidebarNotifyMark } from "./SidebarNotifyMark";
import { COPY_NAME_CLASS, ON_ROW_HOVER_CLASS, ROW_BASE_CLASS, ROW_TWO_LINE_CLASS, rowTrailing } from "./sidebarRowClass";
import { SidebarReadingControls } from "./SidebarReadingControls";
import { SidebarReadingDot } from "./SidebarReadingDot";
import { SidebarRowLight } from "./SidebarRowLight";

const MUTED_STYLE = { color: "var(--text-muted)" } as const;

interface SidebarPinnedRowProps {
  project: ProjectInfo;
  parent?: ProjectInfo;
  // The ⌘1–⌘9 chord that opens it, for the first nine.
  shortcut?: string;
  alert: SidebarAgentRow | null;
  opensIn: ProjectWindow;
  // Whether it has agents to list under it, and whether they're listed.
  canExpand: boolean;
  expanded: boolean;
  listed: SidebarAgentRow[];
  /** The tab being read aloud, when it's folded away under this row. */
  reading: string | null;
  selected: boolean;
  menuOpen: boolean;
  onSelect: () => void;
  onToggleAgents: () => void;
  onOpenMenu: (x: number, y: number) => void;
}

/** A pinned project at the top of the sidebar, drawn the way its row in the
 *  list is, plus the chord that jumps to it. */
export function SidebarPinnedRow({
  project,
  parent,
  shortcut,
  alert,
  opensIn,
  canExpand,
  expanded,
  listed,
  reading,
  selected,
  menuOpen,
  onSelect,
  onToggleAgents,
  onOpenMenu,
}: SidebarPinnedRowProps) {
  const status = computeProjectStatus(project.statusEntries, useAtPlanLimit());
  const nameClass = rowNameClass(status, expanded, Boolean(project.configError));
  const displayName = projectDisplayName(project, parent);
  const work = project.workStatus;
  const noteLine = projectNoteLine(project);
  const layout = useSidebarRowLayout();
  const data = useRowDataOf(layout)(project);
  // The pinned copy of a row leaves origin to the row in the list below.
  const builtIns = { alert: alert !== null, status: noteLine !== null, origin: false };
  const lines = rowLines(layout, data, builtIns);
  const detailProps = {
    data,
    layout,
    builtIns: {
      alert: alert && <SidebarAgentSummary agent={alert} />,
      status: noteLine,
      prOpens: true,
      links: data.links && (
        <SidebarRowLinks
          project={project.name}
          label={displayName}
          about={project.about ?? ""}
          links={data.links}
          named={layout.linkNames}
        />
      ),
    },
  };
  const twoLine = lines.length > 1;
  const controlTop = twoLine ? "top-[14px]" : "top-1/2";
  const trailing = rowTrailing(canExpand, false, reading !== null);

  const identity = (
    <>
      {work && <WorkStatusMark status={work} />}
      <span
        className={project.parentName && !selected ? `truncate ${COPY_NAME_CLASS}` : "truncate"}
        title={project.configError || displayName}
        style={project.configError ? MUTED_STYLE : undefined}
      >
        <SidebarRowName name={displayName} className={nameClass} />
      </span>
      <SidebarSendLaterMark projectName={project.name} />
      <SidebarNotifyMark projectName={project.name} label={displayName} original={project.parentName} />
      {opensIn !== "here" && <SidebarWindowMark opensIn={opensIn} />}
      <SidebarRowSide details={lines[0].left} place="firstLeft" {...detailProps} />
      <SidebarRowSide details={lines[0].right} place="firstRight" {...detailProps} />
      <span className={`${lines[0].right.length ? "" : "ml-auto"} flex shrink-0 items-center gap-1 empty:hidden`}>
        <SidebarRowVideos projectName={project.name} listed={listed} />
        {shortcut && (
          <span
            className={`pl-2 text-[11px] tabular-nums text-[var(--text-muted)] ${
              menuOpen ? "invisible" : "group-hover:invisible"
            }`}
          >
            {shortcut}
          </span>
        )}
      </span>
    </>
  );

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onSelect}
        onContextMenu={(e) => {
          e.preventDefault();
          onOpenMenu(e.clientX, e.clientY);
        }}
        className={`group/row ${twoLine ? ROW_TWO_LINE_CLASS : ROW_BASE_CLASS} ${
          menuOpen ? `${trailing.menu} ring-1 ring-inset ring-[var(--accent-cyan)]/60` : trailing.rest
        } ${
          selected
            ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        }`}
      >
        <span className="flex h-5 shrink-0 items-center">
          {reading ? <SidebarReadingDot terminalId={reading} /> : <SidebarRowLight project={project} listed={listed} />}
        </span>
        {twoLine ? (
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-3">{identity}</span>
            <SidebarRowExtraLines lines={lines.slice(1)} {...detailProps} />
          </span>
        ) : (
          identity
        )}
      </button>
      {canExpand && (
        <span
          className={`absolute ${controlTop} -translate-y-1/2 transition-[right] ${reading ? "flex items-center gap-1" : ""} ${
            menuOpen ? "right-9" : "right-2 group-hover:right-9"
          }`}
        >
          {reading && <SidebarReadingControls className={menuOpen ? "" : ON_ROW_HOVER_CLASS} />}
          <SidebarAgentChevron expanded={expanded} label={displayName} onToggle={onToggleAgents} />
        </span>
      )}
      <RowMenuButton open={menuOpen} label={displayName} placement={controlTop} onOpen={onOpenMenu} />
    </div>
  );
}
