import type { ActionInfo, ProjectInfo } from "../../../types";
import type { JobDraft, JobInfo } from "../../../jobsFormat";
import type { ScheduledJob } from "../../../hooks/useJobs";
import type { AutomationEditSpot } from "../../../store/automationOpen";
import { JobEditorModal } from "./JobEditorModal";
import { RemoveJobDialog } from "./RemoveJobDialog";
import { RunProjectsDialog } from "./RunProjectsDialog";

export type JobEditing =
  // `copy` is what a duplicate starts filled in with, and the paired computer
  // its original is on.
  | { mode: "new"; project?: string; copy?: { draft: JobDraft; host?: string } }
  | { mode: "edit"; project: string; job: JobInfo; at?: AutomationEditSpot }
  | null;

interface JobDialogsProps {
  projects: ProjectInfo[];
  editing: JobEditing;
  editingRunning: boolean;
  onCloseEditor: () => void;
  onSaved: () => void;
  actionsFor: (project: string) => ActionInfo[];
  knownIds: (project: string | null) => string[];
  removing: { project: string; job: JobInfo } | null;
  removingRunning: boolean;
  onCancelRemove: () => void;
  onConfirmRemove: (deleteCopies: boolean) => void;
  runPick: ScheduledJob | null;
  onCancelRunPick: () => void;
  onRunPicked: (projects: string[]) => void;
}

// The three dialogs Automations can raise. They mount identically behind the
// list and behind a job's own page, so both branches render this rather than
// repeating the wiring.
export function JobDialogs({
  projects,
  editing,
  editingRunning,
  onCloseEditor,
  onSaved,
  actionsFor,
  knownIds,
  removing,
  removingRunning,
  onCancelRemove,
  onConfirmRemove,
  runPick,
  onCancelRunPick,
  onRunPicked,
}: JobDialogsProps) {
  const fresh = editing?.mode === "new" ? editing : null;
  return (
    <>
      <JobEditorModal
        open={editing !== null}
        projects={projects.map((p) => p.name)}
        actionsFor={actionsFor}
        knownIds={knownIds}
        editing={
          editing?.mode === "edit"
            ? { project: editing.project, job: editing.job }
            : null
        }
        startAt={editing?.mode === "edit" ? editing.at : fresh?.copy ? "runsIn" : undefined}
        running={editingRunning}
        newProject={fresh?.project}
        newHost={fresh?.copy?.host}
        newDraft={fresh?.copy?.draft}
        onClose={onCloseEditor}
        onSaved={onSaved}
      />
      <RemoveJobDialog
        removing={removing}
        projects={projects}
        running={removingRunning}
        onCancel={onCancelRemove}
        onConfirm={onConfirmRemove}
      />
      <RunProjectsDialog
        open={runPick !== null}
        jobLabel={runPick?.label || runPick?.id || ""}
        targets={runPick?.targets ?? []}
        projects={projects}
        onCancel={onCancelRunPick}
        onRun={onRunPicked}
      />
    </>
  );
}
