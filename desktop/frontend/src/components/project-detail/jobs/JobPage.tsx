import type { ContentZoom } from "../../../hooks/useContentZoom";
import type { ScheduledJob } from "../../../hooks/useJobs";
import { jobIn } from "../../../jobLiveRuns";
import { GLOBAL_COLUMN } from "../../GlobalPageHeader";
import { JobLiveRunView } from "./JobLiveRunView";
import { JobMessages } from "./JobMessages";
import { JobTaskView } from "./JobTaskView";

// The run page open inside an automation's page: a run entry's `at`, the run
// still going, or none.
export type OpenRun = number | "live" | null;

interface JobPageProps {
  project: string;
  job: ScheduledJob;
  run: OpenRun;
  // In a project's tab, which already holds these pages to its own column.
  scoped: boolean;
  visible: boolean;
  refreshKey: number;
  zoom: ContentZoom;
  onRun: (run: OpenRun) => void;
  onBack: () => void;
  onEdit: () => void;
  onRunNow: () => void;
  // Runs it in `project` alone and opens that run.
  onRunAgain: () => Promise<void>;
  // In one project, or in every project the job runs in.
  onStop: (project?: string) => void;
  onRemove: () => void;
  onToggleEnabled: (enabled: boolean) => void;
  onChanged: () => void;
  onOpenCopy: (project: string) => void;
  onSeenUpTo: (at: number) => void;
  // Reads another of a shared automation's projects; absent in a project's tab.
  onPickProject?: (project: string) => void;
}

// An open automation: its runs in one project, or one of those runs.
export function JobPage({
  project,
  job,
  run,
  scoped,
  visible,
  refreshKey,
  zoom,
  onRun,
  onBack,
  onEdit,
  onRunNow,
  onRunAgain,
  onStop,
  onRemove,
  onToggleEnabled,
  onChanged,
  onOpenCopy,
  onSeenUpTo,
  onPickProject,
}: JobPageProps) {
  const here = jobIn(job, project);
  const stopHere = () => onStop(project);
  return (
    <div className={scoped ? "contents" : `${GLOBAL_COLUMN} flex min-h-0 flex-1 flex-col`}>
      {run === "live" ? (
        <JobLiveRunView
          project={project}
          job={here}
          zoom={zoom}
          onBack={() => onRun(null)}
          onStop={stopHere}
          onLanded={onRun}
        />
      ) : run !== null ? (
        <JobTaskView
          project={project}
          key={run}
          job={here}
          rootAt={run}
          refreshKey={refreshKey}
          zoom={zoom}
          onBack={() => onRun(null)}
          onStop={stopHere}
          onRunAgain={onRunAgain}
          onWatch={(rootAt) => onRun(rootAt ?? "live")}
          onChanged={onChanged}
          onOpenCopy={onOpenCopy}
          onSeenUpTo={visible ? onSeenUpTo : undefined}
        />
      ) : (
        <JobMessages
          project={project}
          job={job}
          refreshKey={refreshKey}
          zoom={zoom}
          onBack={onBack}
          onEdit={onEdit}
          onRunNow={onRunNow}
          onStop={onStop}
          onRemove={onRemove}
          onChanged={onChanged}
          onToggleEnabled={onToggleEnabled}
          onOpenCopy={onOpenCopy}
          onOpenTask={onRun}
          onOpenLive={() => onRun("live")}
          onSeenUpTo={onSeenUpTo}
          onPickProject={onPickProject}
        />
      )}
    </div>
  );
}
