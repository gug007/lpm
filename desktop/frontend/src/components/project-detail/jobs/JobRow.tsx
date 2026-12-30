import { ClockIcon } from "../../icons";
import { StatusChip } from "../../ui/StatusChip";
import { hasOnOffSwitch } from "../../../jobsList";
import type { ScheduledJob } from "../../../hooks/useJobs";
import type { JobListActions } from "./JobListSections";
import { JobRowNext } from "./JobRowNext";
import { JobRowTrailing } from "./JobRowTrailing";
import { jobRowAction, jobRowChip, jobRowPreview, type JobPreviewTone } from "./jobRowPreview";
import { lastRanPhrase, quietSinceLastRun } from "../../../jobQuiet";
import { waitingAsks } from "../../../jobAsk";
import { opensMenu } from "../../../menuKey";
import { jobArchived, jobNext, runBlocked } from "../../../jobStanding";
import { useNow } from "../../../hooks/useNow";
import { isStopping } from "../../../jobLiveRuns";
import {
  formatRunningFor,
  formatSchedule,
  jobRunPlace,
} from "../../../jobsFormat";

interface JobRowProps {
  job: ScheduledJob;
  // Which projects the job runs in, shown on the row itself so the list can
  // stay flat instead of grouping by project.
  scopeLabel?: string;
  // The one project the list is for, whose own question is what holds the job.
  project?: string;
  // A rule above the row, inset to its text column.
  divider?: boolean;
  actions: JobListActions;
  // Right-clicked, or asked for its menu from the keyboard.
  onMenu: (x: number, y: number) => void;
}

// The line under the name stays in the body colour; only a warning, which has
// no chip of its own, is tinted, and a quiet line is muted.
function toneClass(tone: JobPreviewTone): string {
  if (tone === "warning") return "text-[var(--accent-amber-text)]";
  return tone === "muted" ? "text-[var(--text-muted)]" : "text-[var(--text-secondary)]";
}

// One automation as a conversation in a messenger list: who it is, where and
// when it runs, and the last thing it said. What it needs from the user puts a
// chip on that line and its button in the row's right-hand column. A list with
// no room beside the text puts the next run under it instead.
export function JobRow({
  job,
  scopeLabel,
  project,
  divider,
  actions,
  onMenu,
}: JobRowProps) {
  const unread = job.unread ?? 0;
  const archived = jobArchived(job);
  const enabled = job.enabled;
  const off = job.valid && (!enabled || archived);
  const asks = waitingAsks(job);
  const now = useNow(job.running === true || asks[0]?.expiresAt !== undefined);
  const switchable = job.valid && hasOnOffSwitch(job);
  // A repo-declared job lives in the repo's own config file, which stays the
  // user's to edit — no delete from here.
  const removable = job.source !== "repo";

  // A shared job runs in many folders at once, so its "running" line aggregates
  // how many are live rather than a single elapsed clock.
  const runningFor = formatRunningFor(job.runningSince, now);
  const elapsedSuffix = runningFor.startsWith("Running —")
    ? runningFor.slice("Running".length)
    : "";
  const stopping = isStopping(job);
  const runningText = stopping
    ? "Stopping…"
    : job.targetCount && job.targetCount > 1
      ? `Running in ${job.runningCount ?? 0} of ${job.targetCount}${elapsedSuffix}`
      : runningFor;
  const place = stopping ? "" : jobRunPlace(job);
  const preview = jobRowPreview(job, place ? `${runningText} · ${place}` : runningText, project, now);

  const meta = [
    scopeLabel,
    job.source === "repo" ? "in repo" : "",
    job.valid && job.schedule ? formatSchedule(job.schedule) : "",
  ].filter(Boolean);
  const ran = lastRanPhrase(job);
  const next = jobNext(job, project);

  const action = jobRowAction(job);
  const answering = action === "answer";
  const chip = jobRowChip(job);

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
      onKeyDown={(e) => {
        if (!opensMenu(e)) return;
        e.preventDefault();
        const box = e.currentTarget.getBoundingClientRect();
        onMenu(box.left + box.width / 2, box.top + box.height / 2);
      }}
      className="group relative flex items-start gap-3 rounded-xl py-3 pl-1 pr-3 transition-colors focus-within:bg-[var(--bg-secondary)] hover:bg-[var(--bg-secondary)]"
    >
      {divider && (
        <span aria-hidden className="absolute left-[78px] right-3 top-0 h-px bg-[var(--border)]" />
      )}
      <span className="flex w-2.5 shrink-0 justify-center pt-4">
        {unread > 0 && !chip && (
          <span aria-label="Unread" className="h-2 w-2 rounded-full bg-[var(--accent-blue)]" />
        )}
      </span>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--bg-hover)] text-[19px] text-[var(--text-muted)]">
        <span className={`grid place-items-center transition-opacity ${off ? "opacity-60" : ""}`}>
          {job.emoji || <ClockIcon size={18} />}
        </span>
      </span>

      <span className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => (job.valid ? actions.open(job) : actions.edit(job))}
          className="block w-full min-w-0 text-left"
        >
          <span className="flex min-w-0 items-baseline gap-2">
            <span
              className={`min-w-0 max-w-[70%] shrink-0 truncate text-[14px] @max-[40rem]:max-w-full ${
                off ? "text-[var(--text-secondary)]" : "text-[var(--text-primary)]"
              } ${unread > 0 ? "font-semibold" : "font-medium"}`}
            >
              {job.label || job.id}
            </span>
            {(meta.length > 0 || ran) && (
              <span className="min-w-0 shrink-[4] truncate text-[12px] text-[var(--text-muted)]">
                {meta.join(" · ")}
                {meta.length > 0 && ran && " · "}
                <span className={quietSinceLastRun(job) ? "text-[var(--text-secondary)]" : ""}>{ran}</span>
              </span>
            )}
          </span>
          <span
            className={`mt-1 line-clamp-2 break-words text-[13px] leading-[1.5] [overflow-wrap:anywhere] ${
              toneClass(off ? "muted" : answering ? "unread" : preview.tone)
            }`}
          >
            {chip && (
              <StatusChip tone={chip.tone} className="mr-2 align-[1px]">
                {chip.label}
              </StatusChip>
            )}
            {archived && !chip && (
              <StatusChip tone="attention" className="mr-2 align-[1px]">
                Paused · project archived
              </StatusChip>
            )}
            {!off && preview.tone === "running" && (
              <span
                aria-hidden
                className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent-green)] align-[2px]"
              />
            )}
            {preview.prefix && !answering && (
              <span className="font-medium text-[var(--text-primary)]">{preview.prefix}</span>
            )}
            {preview.age && <span className="text-[var(--text-muted)]">{preview.age} · </span>}
            {preview.text}
            {preview.deadline && (
              <span className="text-[var(--accent-amber-text)]"> · {preview.deadline}</span>
            )}
          </span>
          {next && next.kind !== "manual" && (
            <span className="mt-1 hidden truncate text-[12px] leading-[1.5] @max-[40rem]:block">
              <JobRowNext next={next} />
            </span>
          )}
        </button>
      </span>

      <JobRowTrailing
        label={job.label || job.id}
        valid={job.valid}
        enabled={enabled}
        running={job.running === true}
        blocked={runBlocked(job, project)}
        stopping={stopping}
        removable={removable}
        switchable={switchable}
        action={action}
        next={next}
        onAnswer={() => actions.open(job)}
        onRunNow={() => actions.runNow(job)}
        onStop={() => actions.stop(job)}
        onEdit={() => actions.edit(job)}
        onDuplicate={job.valid ? () => actions.duplicate(job) : undefined}
        onRemove={() => actions.remove(job)}
        onToggleEnabled={(on) => actions.toggleEnabled(job, on)}
      />
    </div>
  );
}
