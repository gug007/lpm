import { runsCommand } from "../../../jobCommandLog";
import { jobRunStep } from "../../../jobsFormat";
import { runningRunAsks } from "../../../jobLive";
import { stoppingNote, type JobHere } from "../../../jobLiveRuns";
import { ChevronRightIcon } from "../../icons";
import { JobAskCards } from "./JobAskCards";
import { JobLiveOutput } from "./JobLiveOutput";
import { JobTakeOverButton } from "./JobTakeOverButton";

const ACTION_CLASS =
  "shrink-0 rounded-lg px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] transition-colors enabled:hover:bg-[var(--bg-hover)] disabled:opacity-50";

interface JobRunningRowProps {
  project: string;
  job: JobHere;
  // Where it runs and for how long.
  title: string;
  // Which run Stop ends, when it runs in more than one project.
  stopLabel?: string;
  // Absent when it runs only in other projects, so there's no run here to stop.
  onStop?: () => void;
  onOpenCopy: (project: string) => void;
  // Open the run's own page, where it streams in full.
  onOpen?: () => void;
}

// The run in progress at the top of a job's page: how long it has been going,
// what it is doing and where, what it has said lately, the question it asked,
// and how to open it or step in.
export function JobRunningRow({
  project,
  job,
  title,
  stopLabel = "Stop",
  onStop,
  onOpenCopy,
  onOpen,
}: JobRunningRowProps) {
  const copy = job.runningIn;
  const step = jobRunStep(job);
  const stopping = job.run?.stopping === true;
  const note = stopping ? stoppingNote(job) : step && `${step}…`;
  const titleClass = `flex min-w-0 flex-1 items-center gap-1 text-left text-[14.5px] font-medium ${
    stopping ? "text-[var(--text-secondary)]" : "text-[var(--accent-cyan-text)]"
  }`;

  return (
    <div className="flex items-start gap-3 py-3 pl-1 pr-3">
      <span className="w-2.5 shrink-0" />
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--bg-hover)]">
        <span
          className={`h-2 w-2 rounded-full ${
            stopping ? "bg-[var(--text-muted)]" : "animate-pulse bg-[var(--accent-cyan)]"
          }`}
        />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex items-center gap-1">
          {onOpen ? (
            <button type="button" onClick={onOpen} title="Open this run" className={`${titleClass} hover:underline`}>
              <span className="truncate">{title}</span>
              <ChevronRightIcon />
            </button>
          ) : (
            <p className={titleClass}>
              <span className="truncate">{title}</span>
            </p>
          )}
          {job.takeOverIn && !stopping && (
            <JobTakeOverButton
              project={job.takeOverIn}
              jobId={job.id}
              className={`${ACTION_CLASS} hover:text-[var(--text-primary)]`}
            />
          )}
          {onStop && (
            <button
              type="button"
              onClick={onStop}
              disabled={stopping}
              className={`${ACTION_CLASS} max-w-[45%] truncate enabled:hover:text-[var(--accent-red)]`}
            >
              {stopLabel}
            </button>
          )}
        </div>
        {note && <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">{note}</p>}
        {copy && (
          <p className="mt-0.5 truncate text-[13px] text-[var(--text-muted)]">
            {"Working in "}
            <button
              type="button"
              onClick={() => onOpenCopy(copy)}
              title="Open the copy this run works in"
              className="font-medium text-[var(--accent-cyan)] hover:underline"
            >
              {job.runningInName}
            </button>
          </p>
        )}
        {job.running && (
          <div className="mt-2">
            <JobLiveOutput
              project={project}
              jobId={job.id}
              running={!step}
              placeholder="No output yet."
              command={runsCommand(job)}
            />
          </div>
        )}
        <JobAskCards asks={runningRunAsks(job, project)} project={project} jobId={job.id} className="mt-3" />
      </div>
    </div>
  );
}
