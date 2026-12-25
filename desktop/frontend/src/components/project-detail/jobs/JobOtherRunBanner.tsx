import type { JobHere } from "../../../jobLiveRuns";
import { relativeAgo } from "../../../relativeTime";
import { JobBanner } from "./JobBanner";
import { BANNER_BUTTON } from "./jobBannerButton";
import { otherRunTitle } from "./otherRun";

interface JobOtherRunBannerProps {
  job: JobHere;
  onWatch: () => void;
}

// On a finished run's page: the run that is going is another one, which is why
// this page waits. It's watched, and stopped, on its own page.
export function JobOtherRunBanner({ job, onWatch }: JobOtherRunBannerProps) {
  const started = job.runningSince ? relativeAgo(job.runningSince) : "";
  return (
    <JobBanner
      className="mt-4"
      icon={<span className="h-2 w-2 rounded-full bg-[var(--accent-cyan)]" />}
      title={otherRunTitle(job)}
      actions={
        <button type="button" onClick={onWatch} className={BANNER_BUTTON}>
          Watch it
        </button>
      }
    >
      {started && `It started ${started}.`}
    </JobBanner>
  );
}
