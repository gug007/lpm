import { useCallback, useEffect, useState } from "react";
import { errorText } from "../errorText";
import { toast } from "../notifications/toast";
import { MarkAllJobsSeen, MarkJobSeen } from "../../bridge/commands";
import { useAppStore } from "../store/app";
import { useContentZoom } from "../hooks/useContentZoom";
import { useAllJobs } from "../hooks/useAllJobs";
import { startJobRun, useJobCommands } from "../hooks/useJobCommands";
import { useAutomationOpenRequest } from "../hooks/useAutomationOpenRequest";
import { useJobScopeLabel } from "../hooks/useJobScopeLabel";
import { useJobRemoval } from "../hooks/useJobRemoval";
import { useJobStops } from "../hooks/useJobStops";
import { AutomationsPlaceholder } from "./AutomationsPlaceholder";
import { GLOBAL_COLUMN, GLOBAL_SCROLL } from "./GlobalPageHeader";
import { AutomationsHeader, type AutomationsViewMode } from "./AutomationsHeader";
import { useJobListFilter } from "./project-detail/jobs/useJobListFilter";
import { pauseJobsOn, pausedComputers, resumeJobsOn } from "../jobsPause";
import { peerAlias, usePeerState } from "../peer/usePeerState";
import type { JobInfo } from "../jobsFormat";
import { jobName } from "../scheduleBoard";
import { duplicateDraft } from "../jobDuplicate";
import {
  hasOnOffSwitch,
  isUnread,
  rowProject,
  sortJobsForList,
  targetsOfRow,
  unreadIn,
} from "../jobsList";
import type { ScheduledJob } from "../hooks/useJobs";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { JobListSections, type JobListActions } from "./project-detail/jobs/JobListSections";
import { JobOfflineGroups } from "./project-detail/jobs/JobOfflineGroups";
import { JobPauseBanner } from "./project-detail/jobs/JobPauseBanner";
import { JobPage, type OpenRun } from "./project-detail/jobs/JobPage";
import { JobDialogs, type JobEditing } from "./project-detail/jobs/JobDialogs";
import { ScheduleWeekView } from "./project-detail/jobs/schedule/ScheduleWeekView";

// One reader zoom for the whole section — the list, a job's runs, and a run's
// conversation all read at the level the user last picked.
const ZOOM_KEY = "lpm.automations-zoom";
const VIEW_KEY = "lpm.automations-view";

function storedView(): AutomationsViewMode {
  return localStorage.getItem(VIEW_KEY) === "week" ? "week" : "list";
}

interface ScheduledViewProps {
  // A project's Automations tab: only the jobs that run in it, and a new job
  // starts scoped to it. Absent = the app-wide page, every job.
  project?: string;
  // A hidden tab stops refetching on every run, and only the focused pane's
  // tab takes ⌘+ / ⌘−.
  visible?: boolean;
  focused?: boolean;
}

export function ScheduledView({ project, visible = true, focused = true }: ScheduledViewProps) {
  const projects = useAppStore((s) => s.projects);
  const selectProject = useAppStore((s) => s.selectProject);
  const { state: peerState } = usePeerState();
  const { rows, error, refreshKey, refetch } = useAllJobs(visible, peerState);
  const [editing, setEditing] = useState<JobEditing>(null);
  const [open, setOpen] = useState<{ project: string; id: string; run: OpenRun } | null>(null);
  // A multi-project job awaiting the "which projects?" pick before a manual run.
  const [runPick, setRunPick] = useState<ScheduledJob | null>(null);
  const [view, setView] = useState<AutomationsViewMode>(storedView);
  const selectView = (next: AutomationsViewMode) => {
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  };
  // The job editor has its own text surfaces, so it takes ⌘+/⌘− back while open.
  const zoom = useContentZoom(visible && focused && editing === null, ZOOM_KEY);

  const { runNow, toggleEnabled, skipNext } = useJobCommands(refetch);
  const { stop: stopRun, mark: markStops } = useJobStops();

  // In a project's tab a shared job opens on this project's own runs.
  const rowProjectOf = useCallback(
    (job: ScheduledJob) => project ?? rowProject(job),
    [project],
  );

  // Row buttons act on every folder the job runs in, so a shared job's Stop /
  // pause reach all of its projects at once.
  // A manual run in a job with more than one project first asks which to run;
  // a single-project or standalone job runs straight away.
  const runNowJob = (job: ScheduledJob) => {
    const targets = targetsOfRow(job).filter((p) => p !== "");
    if (targets.length > 1) {
      setRunPick(job);
    } else {
      targetsOfRow(job).forEach((p) => runNow(p, job.id));
    }
  };
  useAutomationOpenRequest(
    project ?? null,
    visible,
    rows,
    refetch,
    (job, { project: target, show, edit }) => {
      const from = target ?? rowProject(job);
      setOpen({ project: from, id: job.id, run: show ?? null });
      if (edit) setEditing({ mode: "edit", project: from, job, at: edit });
    },
    runNowJob,
  );
  const toggleEnabledJob = (job: JobInfo, enabled: boolean) =>
    targetsOfRow(job).forEach((p) => toggleEnabled(p, job.id, enabled));

  // The new run opens once the rows know of it, unless the person left the page.
  const runAgain = async (from: NonNullable<typeof open>) => {
    if (!(await startJobRun(from.project, from.id))) return;
    await refetch();
    setOpen((now) => (now === from ? { ...from, run: "live" } : now));
  };

  // Reads what the job left up to `at`, or all of it: in one of its projects, or
  // in each. An older lpm folds them into one count, which only all can clear.
  const markSeenJob = (job: ScheduledJob, only?: string, at?: number) =>
    Promise.all(
      (only !== undefined && job.unreadIn ? [only] : targetsOfRow(job)).map((p) =>
        MarkJobSeen(p, job.id, at).catch(() => {}),
      ),
    );

  // One flat feed — the project each job runs in rides on the row itself.
  // In a project's tab, a shared job's question from another of its projects
  // isn't this one's to answer.
  const marked = (rows ?? []).map(markStops);
  const shown = project
    ? marked
        .filter((row) => targetsOfRow(row).includes(project))
        .map((row) => {
          const asks = row.asks?.filter((ask) => ask.project === project);
          const ask = row.ask && row.ask.project !== project ? asks?.[0] : row.ask;
          return { ...row, ask, asks, unread: unreadIn(row, project) };
        })
    : marked;
  // A computer that isn't answering lists what it said last; those rows wait
  // in their own group and nothing acts on them until it's back.
  const live = shown.filter((row) => !row.offline);
  const hosts = [...new Set(live.map((row) => row.host))];
  const hostName = (slug: string) => peerAlias(peerState.peers, slug);
  const pauses = pausedComputers(live);
  const sameEnd = pauses.all && new Set(pauses.paused.map((pause) => pause.until)).size === 1;
  const pausable = pauses.all ? [] : live.filter((row) => row.valid && row.enabled && hasOnOffSwitch(row));
  const removal = useJobRemoval(peerState.peers, shown, rowProjectOf, refetch);
  const sorted = sortJobsForList(live);
  const unreadRows = sorted.filter(isUnread);
  const filter = useJobListFilter(sorted);
  const unreadCount = unreadRows.length;
  const projectLabel = useCallback(
    (name: string) => displayNameForProjectName(name, projects),
    [projects],
  );
  const scopeLabelFor = useJobScopeLabel(projects, projectLabel, peerState);
  // Stable so the board's memoised layout survives a render that changed
  // nothing about the jobs themselves.
  const rowKeyOf = useCallback(
    (job: ScheduledJob) => `${rowProject(job)}/${job.id}`,
    [],
  );

  const markAllSeen = async () => {
    try {
      if (project) {
        await Promise.all(unreadRows.map((job) => markSeenJob(job, project)));
      } else {
        await MarkAllJobsSeen();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const actionsFor = (project: string) =>
    projects.find((p) => p.name === project)?.actions ?? [];

  // Every job id in use (null = anywhere) — so a new job never silently takes
  // over an id another config layer already uses.
  const knownIds = (project: string | null) =>
    (rows ?? [])
      .filter((r) => project === null || r.project === project)
      .map((r) => r.id);

  // A job waiting on a question opens where it's waiting.
  const openJobPage = (job: ScheduledJob) =>
    setOpen({ project: project ?? job.ask?.project ?? rowProject(job), id: job.id, run: null });
  const editJob = (job: ScheduledJob) =>
    setEditing({ mode: "edit", project: rowProjectOf(job), job });
  const removeJobRow = (job: ScheduledJob) =>
    removal.setRemoving({ project: rowProjectOf(job), job });
  const newJob = () => setEditing({ mode: "new", project });
  const duplicateJob = (job: ScheduledJob) =>
    duplicateDraft(rowProjectOf(job), job, (rows ?? []).map(jobName))
      .then((draft) => setEditing({ mode: "new", project, copy: { draft, host: job.host } }))
      .catch((err) => toast.error(`Couldn't duplicate this automation: ${errorText(err)}`));
  const listActions: JobListActions = {
    runNow: runNowJob,
    stop: (job) => stopRun(job),
    toggleEnabled: toggleEnabledJob,
    skipNext,
    open: openJobPage,
    edit: editJob,
    duplicate: (job) => void duplicateJob(job),
    markSeen: (job) => void markSeenJob(job, project),
    remove: removeJobRow,
  };

  // A shared job opens on any of its projects' runs, not only its first.
  const openJob = open
    ? live.find(
        (r) =>
          r.id === open.id &&
          (rowProjectOf(r) === open.project || targetsOfRow(r).includes(open.project)),
      )
    : undefined;
  useEffect(() => {
    if (open && rows !== null && !openJob) setOpen(null);
  }, [open, rows, openJob]);

  // The list and a job's own page raise the same dialogs.
  const dialogs = (
    <JobDialogs
      projects={projects}
      editing={editing}
      editingRunning={
        editing?.mode === "edit" && removal.isRunning(editing.project, editing.job.id)
      }
      onCloseEditor={() => setEditing(null)}
      onSaved={() => void refetch()}
      actionsFor={actionsFor}
      knownIds={knownIds}
      removing={removal.removing}
      removingRunning={removal.running}
      onCancelRemove={() => removal.setRemoving(null)}
      onConfirmRemove={(deleteCopies) => void removal.remove(deleteCopies)}
      runPick={runPick}
      onCancelRunPick={() => setRunPick(null)}
      onRunPicked={(selected) => {
        const job = runPick;
        setRunPick(null);
        if (job) selected.forEach((p) => runNow(p, job.id));
      }}
    />
  );

  const scoped = project !== undefined;

  if (open && openJob) {
    return (
      <>
        <JobPage
          project={open.project}
          job={openJob}
          run={open.run}
          scoped={scoped}
          visible={visible}
          refreshKey={refreshKey}
          zoom={zoom}
          onRun={(run) => setOpen({ ...open, run })}
          onBack={() => setOpen(null)}
          onEdit={() => setEditing({ mode: "edit", project: open.project, job: openJob })}
          onRunNow={() => runNowJob(openJob)}
          onRunAgain={() => runAgain(open)}
          onStop={(only) => stopRun(openJob, only)}
          onRemove={() => removal.setRemoving({ project: open.project, job: openJob })}
          onToggleEnabled={(enabled) => toggleEnabledJob(openJob, enabled)}
          onChanged={() => void refetch()}
          onOpenCopy={selectProject}
          onSeenUpTo={(at) => void markSeenJob(openJob, open.project, at)}
          onPickProject={scoped ? undefined : (name) => setOpen({ ...open, project: name })}
        />
        {dialogs}
      </>
    );
  }

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${scoped ? "overflow-hidden" : ""}`}>
      <AutomationsHeader
        scoped={scoped}
        hasJobs={shown.length > 0}
        unreadCount={unreadCount}
        view={view}
        onViewChange={selectView}
        filterCounts={filter.counts}
        filter={filter.active}
        onFilterChange={filter.pick}
        zoom={zoom}
        onMarkAllSeen={() => void markAllSeen()}
        pausable={scoped ? [] : pausable}
        onPauseAll={(until) => void pauseJobsOn(hosts, until, hostName)}
        onNewJob={newJob}
      />

      <div
        ref={zoom.surfaceRef}
        className={`overflow-x-hidden pb-6 pt-3 ${scoped ? "min-h-0 flex-1 overflow-y-auto" : GLOBAL_SCROLL}`}
      >
        <div className={scoped ? "" : GLOBAL_COLUMN}>
          {shown.length === 0 ? (
            <AutomationsPlaceholder
              error={error}
              loading={rows === null}
              scoped={scoped}
              onRetry={() => void refetch()}
              onNewJob={newJob}
            />
          ) : (
            <>
              {error && (
                <p className="mb-3 rounded-lg bg-[color-mix(in_srgb,var(--accent-red)_12%,var(--bg-primary))] px-3 py-2 text-[12px] leading-snug text-[var(--accent-red-text)]">
                  Couldn't refresh scheduled jobs: {error}
                </p>
              )}
              {(sameEnd ? pauses.paused.slice(0, 1) : pauses.paused).map((pause) => (
                <JobPauseBanner
                  key={pause.host ?? ""}
                  pause={pause}
                  on={sameEnd ? undefined : pause.host ? hostName(pause.host) : "this computer"}
                  onResume={() => void resumeJobsOn(sameEnd ? hosts : [pause.host], hostName)}
                />
              ))}
              {view === "week" ? (
                <div className="min-w-0" style={{ zoom: zoom.zoom }}>
                  <ScheduleWeekView
                    jobs={sorted}
                    scopeLabelFor={scopeLabelFor}
                    keyOf={rowKeyOf}
                    projectLabel={projectLabel}
                    onOpen={openJobPage}
                    onRunNow={runNowJob}
                    onStop={(job) => stopRun(job)}
                  />
                </div>
              ) : (
                <JobListSections
                  rows={filter.rows}
                  project={project}
                  zoom={zoom.zoom}
                  scopeLabelFor={scopeLabelFor}
                  rowKeyOf={rowKeyOf}
                  actions={listActions}
                />
              )}
              <JobOfflineGroups
                rows={shown}
                peers={peerState.peers}
                scopeLabelFor={scopeLabelFor}
                zoom={zoom.zoom}
              />
            </>
          )}
        </div>
      </div>

      {dialogs}
    </div>
  );
}
