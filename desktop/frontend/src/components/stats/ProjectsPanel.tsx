import { Fragment, useCallback, useMemo, useState } from "react";
import type { DailyUsage, PreviousUsage, UsageBreakdown } from "../../types";
import { useAppStore } from "../../store/app";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { bucketDays, defaultGrain } from "./chartBuckets";
import {
  type ProjectPanelRow,
  type ProjectSortKey,
  projectPanelRows,
  sortProjectRows,
} from "./projectsPanelRows";
import { type Copies, REMOVED_PROJECTS } from "./statsGroups";
import { ProjectRow } from "./ProjectRow";
import { ProjectsColumns } from "./ProjectsColumns";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const COLLAPSED_COUNT = 8;

interface ProjectsPanelProps {
  /** The days in view (the pinned span, or the whole period). */
  days: DailyUsage[];
  /** Every day of the period, for the sparklines. */
  periodDays: DailyUsage[];
  /** The period's project rows, for an older computer that sends no per-day ones. */
  fallback: UsageBreakdown[];
  previous?: PreviousUsage;
  copies?: Copies;
  /** "vs Aug 26 – Sep 24", when there's a period before to compare with. */
  changeLabel?: string;
  emptyLabel: string;
  focused: string | null;
  onFocus: (project: string | null) => void;
  /** The rows are this computer's projects (alone or added to others'). */
  localNames: boolean;
}

export function ProjectsPanel({
  days,
  periodDays,
  fallback,
  previous,
  copies,
  changeLabel,
  emptyLabel,
  focused,
  onFocus,
  localNames,
}: ProjectsPanelProps) {
  const reducedMotion = usePrefersReducedMotion();
  const allProjects = useAppStore((s) => s.projects);
  const selectProject = useAppStore((s) => s.selectProject);
  const [sortKey, setSortKey] = useState<ProjectSortKey>("tokens");
  const [descending, setDescending] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());

  // The stats key is the project's config name (see agent_usage.rs); resolve it
  // to the label-aware display name.
  const nameOf = useCallback(
    (key: string) => (localNames ? displayNameForProjectName(key, allProjects) : key),
    [allProjects, localNames],
  );

  const buckets = useMemo(
    () => bucketDays(periodDays, defaultGrain(periodDays.length)),
    [periodDays],
  );
  const rows = useMemo(
    () => projectPanelRows(days, fallback, buckets, previous, copies),
    [days, fallback, buckets, previous, copies],
  );
  const showCost = rows.some((row) => row.cost !== null);
  const showChange = previous !== undefined;
  const activeSort =
    (sortKey === "cost" && !showCost) || (sortKey === "change" && !showChange) ? "tokens" : sortKey;
  const removed = rows.find((row) => row.key === REMOVED_PROJECTS);
  const sort = (list: ProjectPanelRow[]) => sortProjectRows(list, activeSort, descending, nameOf);
  const sorted = sort(rows.filter((row) => row !== removed));
  const shown = expanded ? sorted : sorted.slice(0, COLLAPSED_COUNT);

  const onSort = (key: ProjectSortKey) => {
    if (key === activeSort) {
      setDescending((value) => !value);
    } else {
      setSortKey(key);
      setDescending(key !== "name");
    }
  };

  const toggleCopies = (key: string) =>
    setUnfolded((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const rowProps = (row: ProjectPanelRow) => ({
    row,
    name: nameOf(row.key),
    focused: row.key === focused,
    canOpen: allProjects.some((project) => project.name === row.key),
    showSpark: buckets.length > 1,
    showCost,
    showChange,
    reducedMotion,
    onFocus: () => onFocus(row.key === focused ? null : row.key),
    onOpen: () => selectProject(row.key),
  });

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)]">
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
        <h2 className="text-sm font-semibold">Projects</h2>
        {showChange && changeLabel && (
          <span className="truncate text-[11px] text-[var(--text-muted)]">Change {changeLabel}</span>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="px-4 pb-5 pt-1 text-[12px] text-[var(--text-muted)]">Nothing {emptyLabel}</div>
      ) : (
        <>
          <ProjectsColumns
            sortKey={activeSort}
            descending={descending}
            showSpark={buckets.length > 1}
            showCost={showCost}
            showChange={showChange}
            changeLabel={changeLabel}
            onSort={onSort}
          />
          <div className="divide-y divide-[var(--border)]">
            {shown.map((row) => (
              <Fragment key={row.key}>
                <ProjectRow
                  {...rowProps(row)}
                  kind="project"
                  unfolded={unfolded.has(row.key)}
                  onUnfold={() => toggleCopies(row.key)}
                />
                {unfolded.has(row.key) &&
                  sort(row.copies).map((copy) => (
                    <ProjectRow key={copy.key} {...rowProps(copy)} kind="copy" />
                  ))}
              </Fragment>
            ))}
            {removed && (
              <ProjectRow {...rowProps(removed)} kind="removed" />
            )}
          </div>
          {sorted.length > COLLAPSED_COUNT && (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="w-full border-t border-[var(--border)] px-4 py-2 text-[12px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--accent-blue)]"
            >
              {expanded ? "Show less" : `Show all (${sorted.length})`}
            </button>
          )}
        </>
      )}
    </div>
  );
}
