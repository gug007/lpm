import type { JobHere } from "../../../jobLiveRuns";

// The run going now, on the page of a run it has nothing to do with: a newer
// one, or a reply in another conversation. An older lpm doesn't say which.
function kind(job: JobHere): "newer" | "reply" | "unknown" {
  if (!job.run || job.run.unexplained) return "unknown";
  return job.run.follows === undefined ? "newer" : "reply";
}

export function otherRunTitle(job: JobHere): string {
  switch (kind(job)) {
    case "newer":
      return "A newer run is going.";
    case "reply":
      return "A reply to another run is going.";
    default:
      return "This automation is running.";
  }
}

/** Why the reply box is closed, and when it opens again. */
export function otherRunReplyHint(job: JobHere): string {
  switch (kind(job)) {
    case "newer":
      return "You can reply here when the newer run ends…";
    case "reply":
      return "You can reply here when the other reply ends…";
    default:
      return "You can reply here when the run ends…";
  }
}
