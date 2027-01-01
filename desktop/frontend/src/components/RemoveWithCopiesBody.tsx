import { DeletedCopiesList } from "./DeletedCopiesList";
import { projectDisplayName } from "./ProjectNameDisplay";
import { count } from "../count";
import { useCopyChecks } from "../hooks/useCopyChecks";
import type { ProjectInfo } from "../types";

// Room for each copy's name beside the work it would lose.
export const COPIES_DIALOG_WIDTH = "w-[460px] max-w-[calc(100vw-32px)]";

interface RemoveWithCopiesBodyProps {
  project: ProjectInfo;
  copies: ProjectInfo[];
}

// What removing an original with copies does: its own folder stays, theirs go.
export function RemoveWithCopiesBody({ project, copies }: RemoveWithCopiesBodyProps) {
  const { checks } = useCopyChecks(copies);
  return (
    <>
      Deleting <span className="font-medium text-[var(--text-primary)]">{projectDisplayName(project)}</span> also
      permanently deletes its {count(copies.length, "duplicate", "duplicates")} from disk.
      <DeletedCopiesList
        copies={copies}
        checks={checks}
        labelOf={(copy) => projectDisplayName(copy, project)}
        className="mt-3"
      />
      <span className="mt-3 block">The original's source folder stays on disk.</span>
    </>
  );
}
