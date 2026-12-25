import type { JobHere } from "../../../jobLiveRuns";
import { runningRunAsks } from "../../../jobLive";
import { formatRunningFor } from "../../../jobsFormat";
import { JobAskCards } from "./JobAskCards";
import { JobLiveConversation } from "./JobLiveConversation";
import { JobMessageBubble } from "./JobMessageBubble";
import { JobTakeOverButton } from "./JobTakeOverButton";

const ACTION_CLASS =
  "shrink-0 text-[11px] font-medium text-[var(--text-muted)] transition-colors disabled:opacity-50";

interface JobReplyUnderWayProps {
  project: string;
  job: JobHere;
  // What was asked; empty for an answer, which its question already shows.
  text: string;
  now: number;
  onStop: () => void;
  onAnswered: () => void;
  onGrow: () => void;
}

// A message the agent is still answering, at the end of its conversation: how
// long it has been at it, and what it has said so far.
export function JobReplyUnderWay({ project, job, text, now, onStop, onAnswered, onGrow }: JobReplyUnderWayProps) {
  const stopping = job.run?.stopping === true;
  return (
    <div className="mt-6">
      {text && <JobMessageBubble text={text} className="mb-2" />}
      <div className="flex items-center gap-2.5 py-2">
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            stopping ? "bg-[var(--text-muted)]" : "animate-pulse bg-[var(--accent-cyan)]"
          }`}
        />
        <span className="min-w-0 flex-1 truncate text-[12.5px] text-[var(--text-secondary)]">
          {stopping ? "Stopping…" : formatRunningFor(job.runningSince, now)}
        </span>
        {job.takeOverIn && !stopping && (
          <JobTakeOverButton project={job.takeOverIn} jobId={job.id} className={`${ACTION_CLASS} hover:text-[var(--text-primary)]`} />
        )}
        <button
          type="button"
          onClick={onStop}
          disabled={stopping}
          className={`${ACTION_CLASS} enabled:hover:text-[var(--accent-red)]`}
        >
          Stop
        </button>
      </div>
      <JobLiveConversation
        project={project}
        jobId={job.id}
        running={job.running === true && !job.runningStep}
        onGrow={onGrow}
      />
      <JobAskCards
        asks={runningRunAsks(job, project)}
        project={project}
        jobId={job.id}
        onAnswered={onAnswered}
        className="mt-3"
      />
    </div>
  );
}
