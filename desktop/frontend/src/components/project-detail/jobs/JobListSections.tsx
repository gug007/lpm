import { useState } from "react";
import type { ScheduledJob } from "../../../hooks/useJobs";
import { JobRow } from "./JobRow";
import { JobRowMenu } from "./JobRowMenu";

export interface JobListActions {
  runNow: (job: ScheduledJob) => void;
  stop: (job: ScheduledJob) => void;
  toggleEnabled: (job: ScheduledJob, enabled: boolean) => void;
  // Leaves its next run out, or puts it back.
  skipNext: (job: ScheduledJob, skip: boolean) => void;
  open: (job: ScheduledJob) => void;
  edit: (job: ScheduledJob) => void;
  duplicate: (job: ScheduledJob) => void;
  markSeen: (job: ScheduledJob) => void;
  remove: (job: ScheduledJob) => void;
}

interface JobListSectionsProps {
  // In the order they show (sortJobsForList).
  rows: ScheduledJob[];
  // The one project the list is for; absent on the app-wide page.
  project?: string;
  // Reader zoom for the section, applied here so the header above it stays put.
  zoom: number;
  scopeLabelFor: (job: ScheduledJob) => string;
  rowKeyOf: (job: ScheduledJob) => string;
  actions: JobListActions;
}

// The flat Automations feed, read like a messenger's chat list. Each unread row
// carries its own dot, and the project each job runs in rides on the row, so the
// list never groups. Its own width, not the window's, decides how rows lay out.
export function JobListSections({
  rows,
  project,
  zoom,
  scopeLabelFor,
  rowKeyOf,
  actions,
}: JobListSectionsProps) {
  const [menu, setMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  const menuJob = menu && rows.find((job) => rowKeyOf(job) === menu.key);
  return (
    <div className="@container flex flex-col" style={{ zoom }}>
      {rows.map((job, i) => (
        <JobRow
          key={rowKeyOf(job)}
          job={job}
          scopeLabel={scopeLabelFor(job)}
          project={project}
          divider={i > 0}
          actions={actions}
          onMenu={(x, y) => setMenu({ key: rowKeyOf(job), x, y })}
        />
      ))}
      {menu && menuJob && (
        <JobRowMenu
          key={`${menu.key} ${menu.x} ${menu.y}`}
          x={menu.x}
          y={menu.y}
          job={menuJob}
          project={project}
          actions={actions}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
