import { useCallback } from "react";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { RowSelect } from "./RowSelect";
import { NamePicker } from "./NamePicker";
import { LinearConnectRow } from "./LinearConnectRow";
import { Row, TIME_INPUT_CLASS } from "./JobFormRows";
import { labelsOf } from "./eventChoices";
import { useGitHost } from "../../../gitForge";
import type { DuplicateMode, JobDraft } from "../../../jobsFormat";
import { splitNames, TRACKER_OPTIONS, type IssueTracker } from "../../../jobsEvents";

const RUNS_IN: { value: DuplicateMode; label: string }[] = [
  { value: "worktree", label: "A Git worktree named from the issue" },
  { value: "copy", label: "A fresh copy" },
  { value: "none", label: "The project itself" },
];

// An issue event's rows: where its issues are, the labels it listens for, a
// Linear team and key, and what the run works in.
export function IssueEventRows({
  draft,
  patch,
  project,
  root,
  host,
  canDuplicate,
}: {
  draft: JobDraft;
  patch: (values: Partial<JobDraft>) => void;
  project: string | undefined;
  root: string;
  host: string | undefined;
  canDuplicate: boolean;
}) {
  const forge = useGitHost(root, Boolean(root) && draft.eventTracker === "");
  const tracker: IssueTracker = draft.eventTracker || forge?.kind || "github";
  const loadLabels = useCallback(() => labelsOf(project, tracker, host), [project, tracker, host]);

  return (
    <>
      <Row label="From">
        <SegmentedControl
          variant="subtle"
          ariaLabel="From"
          value={tracker}
          onChange={(eventTracker) => patch({ eventTracker })}
          options={TRACKER_OPTIONS}
        />
      </Row>
      {tracker === "linear" && <LinearConnectRow host={host} />}
      {draft.eventOn === "issueLabeled" && (
        <Row label="Label">
          <NamePicker
            key={tracker}
            ariaLabel="Label"
            value={splitNames(draft.eventLabels)}
            onChange={(labels) => patch({ eventLabels: labels.join(", ") })}
            anyLabel="Pick a label"
            noun="label"
            load={project || tracker === "linear" ? loadLabels : undefined}
            required
          />
        </Row>
      )}
      {tracker === "linear" && (
        <Row label="Team">
          <input
            aria-label="Team"
            value={draft.eventTeam}
            placeholder="Any team"
            spellCheck={false}
            autoCapitalize="characters"
            autoCorrect="off"
            onChange={(e) => patch({ eventTeam: e.target.value })}
            className={`${TIME_INPUT_CLASS} min-w-0 flex-1 placeholder:text-[var(--text-muted)]`}
          />
        </Row>
      )}
      {canDuplicate && (
        <Row label="Runs in">
          <RowSelect
            ariaLabel="Runs in"
            value={draft.duplicateMode}
            onChange={(duplicateMode) => patch({ duplicateMode: duplicateMode as DuplicateMode })}
            options={RUNS_IN}
          />
        </Row>
      )}
    </>
  );
}
