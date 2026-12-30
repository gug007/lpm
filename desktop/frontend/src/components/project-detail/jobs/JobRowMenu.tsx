import { createPortal } from "react-dom";
import { ArrowRight, Check, Power } from "lucide-react";
import type { ScheduledJob } from "../../../hooks/useJobs";
import { isStopping } from "../../../jobLiveRuns";
import { hasOnOffSwitch, isUnread } from "../../../jobsList";
import { runBlocked } from "../../../jobStanding";
import { CopyIcon, PencilIcon, StopIcon, TrashIcon } from "../../icons";
import { ContextMenuItem } from "../../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../../ui/ContextMenuShell";
import { PlayIcon } from "../icons";
import type { JobListActions } from "./JobListSections";

// An automation row's right-click menu: what its buttons do, in words, and
// marking only this one read. In the page's body, since the list is zoomed.
export function JobRowMenu({
  x,
  y,
  job,
  project,
  actions,
  onClose,
}: {
  x: number;
  y: number;
  job: ScheduledJob;
  // The one project the list is for; absent on the app-wide page.
  project?: string;
  actions: JobListActions;
  onClose: () => void;
}) {
  const close = (act: (job: ScheduledJob) => void) => () => {
    act(job);
    onClose();
  };
  const blocked = runBlocked(job, project);
  const unread = isUnread(job);

  return createPortal(
    <ContextMenuShell x={x} y={y} minWidth={176} onClose={onClose}>
      {job.valid && (
        <>
          <ContextMenuItem label="Open" icon={<ArrowRight size={13} />} onClick={close(actions.open)} />
          <ContextMenuSeparator />
        </>
      )}
      {job.running ? (
        <ContextMenuItem label="Stop" icon={<StopIcon />} disabled={isStopping(job)} onClick={close(actions.stop)} />
      ) : (
        <ContextMenuItem
          label="Run now"
          icon={<PlayIcon />}
          disabled={blocked !== undefined}
          title={blocked}
          onClick={close(actions.runNow)}
        />
      )}
      <ContextMenuItem label="Edit" icon={<PencilIcon size={13} />} onClick={close(actions.edit)} />
      {job.valid && (
        <ContextMenuItem label="Duplicate" icon={<CopyIcon size={13} />} onClick={close(actions.duplicate)} />
      )}
      <ContextMenuSeparator />
      <ContextMenuItem
        label="Mark as read"
        icon={<Check size={13} />}
        disabled={!unread}
        title={unread ? undefined : "Nothing new since you last looked"}
        onClick={close(actions.markSeen)}
      />
      {job.valid && hasOnOffSwitch(job) && (
        <ContextMenuItem
          label={job.enabled ? "Turn off" : "Turn on"}
          icon={<Power size={13} />}
          onClick={close((j) => actions.toggleEnabled(j, !j.enabled))}
        />
      )}
      {job.source !== "repo" && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem
            destructive
            label="Remove…"
            icon={<TrashIcon size={13} />}
            onClick={close(actions.remove)}
          />
        </>
      )}
    </ContextMenuShell>,
    document.body,
  );
}
