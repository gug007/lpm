import { useState } from "react";
import { offeredCopies } from "../../mergedCopies";
import { agentBusy } from "../../sidebarAgents";
import { useAppStore } from "../../store/app";
import { useMergedCopies } from "../../store/mergedCopies";
import type { ProjectInfo } from "../../types";
import { BatchDeleteDialog } from "../BatchDeleteDialog";
import { choiceClass } from "./boardChoice";

const NOT_DISMISSED: Record<string, number> = {};

/** A merged copy's last step: removing it, by the sidebar's own merged offer's
 *  rule, once nothing in it would be lost and no agent in it is at work. */
export function BoardLaneCleanUp({ project }: { project: ProjectInfo }) {
  const removing = useAppStore((s) => s.removingNames.has(project.name));
  const offered = useMergedCopies(
    (s) =>
      offeredCopies([project], { entries: s.entries, dismissed: NOT_DISMISSED, skip: (p) => removing || agentBusy(p) })
        .length > 0,
  );
  const removeProjectsBatch = useAppStore((s) => s.removeProjectsBatch);
  // The parent the dialog names, looked up as it opens.
  const [parents, setParents] = useState<Map<string, ProjectInfo> | null>(null);
  if (!offered) return null;
  return (
    <>
      <button
        type="button"
        className={choiceClass(false)}
        onClick={() =>
          setParents(new Map(useAppStore.getState().projects.filter((p) => p.name === project.parentName).map((p) => [p.name, p])))
        }
      >
        Clean up copy
      </button>
      {parents && (
        <BatchDeleteDialog
          open
          projects={[project]}
          projectByName={parents}
          merged
          onCancel={() => setParents(null)}
          onConfirm={() => {
            setParents(null);
            void removeProjectsBatch([project.name]);
          }}
        />
      )}
    </>
  );
}
