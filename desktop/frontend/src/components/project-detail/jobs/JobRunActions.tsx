import type { JobHere } from "../../../jobLiveRuns";
import { offersRunAgain, runAgainBlocked } from "../../../jobRunAgain";
import { jobThreadTail, type JobThread } from "../../../jobsFormat";
import { JobContinueButton } from "./JobContinueButton";
import { JobRunAgainButton } from "./JobRunAgainButton";

interface JobRunActionsProps {
  project: string;
  job: JobHere;
  threads: JobThread[];
  thread: JobThread;
  onRunAgain: () => Promise<void>;
}

// What a run's page offers once the run has ended: another go at one that went
// wrong, and its conversation in a terminal.
export function JobRunActions({ project, job, threads, thread, onRunAgain }: JobRunActionsProps) {
  const tail = jobThreadTail(thread);
  return (
    <>
      {offersRunAgain(threads, thread) && (
        <JobRunAgainButton blocked={runAgainBlocked(job, project)} onRunAgain={onRunAgain} />
      )}
      {tail.terminalIn && <JobContinueButton project={project} jobId={job.id} at={tail.at} />}
    </>
  );
}
