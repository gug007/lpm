import { DeletedCopiesList } from "./DeletedCopiesList";
import { projectDisplayName } from "./ProjectNameDisplay";
import { useCopyChecks } from "../hooks/useCopyChecks";
import { trashName } from "../platform";
import type { ProjectInfo } from "../types";

interface TrashProjectBodyProps {
  project: ProjectInfo;
  copies: ProjectInfo[];
}

// What "Remove from disk" does: the project's folder goes to the trash, and its
// copies' folders are deleted outright.
export function TrashProjectBody({ project, copies }: TrashProjectBodyProps) {
  const { checks } = useCopyChecks(copies);
  return (
    <>
      Remove <span className="font-medium text-[var(--text-primary)]">{projectDisplayName(project)}</span> from lpm and
      move its source folder to the {trashName()}? You can restore the folder from there.
      {copies.length > 0 && (
        <>
          <span className="mt-2 block">
            {copies.length === 1 ? "Its duplicate is" : `Its ${copies.length} duplicates are`} deleted for good:
          </span>
          <DeletedCopiesList
            copies={copies}
            checks={checks}
            labelOf={(copy) => projectDisplayName(copy, project)}
            className="mt-2"
          />
        </>
      )}
    </>
  );
}
