import { useEffect, useId, useRef } from "react";
import { ActionPicker } from "../../ActionPicker";
import type { ActionInfo } from "../../../types";
import type { ProjectOption } from "../../../projectOptions";
import { ProjectPickList } from "./ProjectPickList";
import { RowMenu } from "./RowMenu";

// The action an automation runs. An action belongs to one project, so while
// there isn't one this asks for it first, and its actions take over from there.
export function JobActionField({
  project,
  projectLabel,
  options,
  onProject,
  shared,
  actions,
  value,
  missing,
  ranIt,
  onChange,
}: {
  project: string | undefined;
  projectLabel: string;
  options: ProjectOption[];
  onProject: (project: string) => void;
  // The action it already runs in several projects, which only its config can
  // set.
  shared: string | null;
  // The project's actions; null while they can't be read.
  actions: ActionInfo[] | null;
  value: string;
  // The action picked that the project doesn't have.
  missing: string | null;
  // The automation as saved ran that action in this project.
  ranIt: boolean;
  onChange: (action: string) => void;
}) {
  const noteId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const picked = useRef(false);

  // The menu that was open is gone once a project is picked, so its action is
  // next for the keyboard.
  useEffect(() => {
    if (!picked.current || !project) return;
    picked.current = false;
    boxRef.current?.querySelector("button")?.focus();
  }, [project]);

  const box = "rounded-xl bg-[var(--bg-secondary)]/40 px-4 py-3";
  if (!project) {
    return (
      <div className={box}>
        <p className="mb-2 text-[12px] text-[var(--text-muted)]">
          {shared
            ? `This automation runs “${shared}” in each of its projects. To run another action, pick the project it belongs to.`
            : "An action belongs to one project. Pick the project, then the action."}
        </p>
        <RowMenu variant="field" label="Choose a project" menuClassName="flex flex-col overflow-hidden">
          {(close) => (
            <ProjectPickList
              header="Projects"
              options={options}
              picked={[]}
              onPick={(name) => {
                picked.current = true;
                close();
                onProject(name);
              }}
            />
          )}
        </RowMenu>
      </div>
    );
  }

  const note =
    missing &&
    (ranIt
      ? `This automation ran “${missing}”, which ${projectLabel} doesn't have any more. ${
          actions?.length ? "Pick another action." : "It has no other actions, so pick a command or AI prompt instead."
        }`
      : `${projectLabel} doesn't have the action “${missing}”. ${
          actions?.length ? "Pick another action." : "It has no actions yet, so pick a command or AI prompt instead."
        }`);

  return (
    <div ref={boxRef} className={box}>
      {actions === null ? (
        <p className="text-[12px] text-[var(--text-muted)]">
          {projectLabel}'s actions can't be read right now.
        </p>
      ) : actions.length > 0 ? (
        <ActionPicker
          actions={actions}
          value={value}
          onChange={onChange}
          scope={project}
          problemId={note ? noteId : undefined}
        />
      ) : (
        !note && (
          <p className="text-[12px] text-[var(--text-muted)]">
            This project has no actions yet. Pick a command or AI prompt instead.
          </p>
        )
      )}
      {note && (
        <p
          id={noteId}
          role="status"
          className={`px-1 text-[12px] leading-snug text-[var(--accent-amber-text)] ${actions?.length ? "mt-2" : ""}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}
