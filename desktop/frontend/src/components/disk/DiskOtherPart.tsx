import { prefixName } from "../../peer/markers";
import { useAppStore } from "../../store/app";
import { sizeText, useDiskOthers, type Part } from "../../store/diskOthers";

const ROW = "flex min-h-6 w-full items-center gap-3 pl-9 text-left";

/** One project, virtual machine tool or agent with what it takes. A project opens. */
export function DiskOtherPart({ part }: { part: Part }) {
  const machine = useDiskOthers((s) => s.machine);
  const name = part.project && (machine ? prefixName(machine, part.project) : part.project);
  const isListed = useAppStore((s) => s.projects.some((p) => p.name === name));
  // An archived one of another computer isn't here to show.
  const canOpen = !!name && (isListed || (part.archived && !machine));
  const open = () => {
    const app = useAppStore.getState();
    if (isListed) app.selectProject(name!);
    else void app.openArchived(name!);
  };
  const said = (
    <>
      <span className={`min-w-0 flex-1 truncate text-[var(--text-secondary)] ${canOpen ? "group-hover/part:text-[var(--text-primary)] group-hover/part:underline" : ""}`}>
        {part.name}
        {part.archived && <span className="text-[var(--text-muted)]"> · Archived</span>}
      </span>
      <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">{sizeText(part)}</span>
    </>
  );
  return (
    <li>
      {canOpen ? (
        <button
          type="button"
          onClick={open}
          className={`group/part ${ROW} rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]`}
        >
          {said}
        </button>
      ) : (
        <span className={ROW}>{said}</span>
      )}
    </li>
  );
}
