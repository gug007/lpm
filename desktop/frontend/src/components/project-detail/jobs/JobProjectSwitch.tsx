import type { JobInfo } from "../../../jobsFormat";
import { targetsOfRow, unreadIn } from "../../../jobsList";
import { SegmentedControl } from "../../ui/SegmentedControl";

interface JobProjectSwitchProps {
  job: JobInfo;
  project: string;
  labelOf: (project: string) => string;
  onPick: (project: string) => void;
}

// The projects a shared automation runs in, each with its own runs, and a dot on
// the ones that hold something new.
export function JobProjectSwitch({ job, project, labelOf, onPick }: JobProjectSwitchProps) {
  const options = targetsOfRow(job).map((name) => {
    const unread = job.unreadIn ? unreadIn(job, name) : 0;
    return {
      value: name,
      label: (
        <span className="flex items-center gap-1.5">
          <span className="max-w-48 truncate">{labelOf(name)}</span>
          {unread > 0 && (
            <span
              role="img"
              aria-label={`${unread} new`}
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-blue)]"
            />
          )}
        </span>
      ),
    };
  });
  return (
    <div className="mb-3 flex">
      <SegmentedControl value={project} options={options} onChange={onPick} ariaLabel="Project" className="flex-wrap" />
    </div>
  );
}
