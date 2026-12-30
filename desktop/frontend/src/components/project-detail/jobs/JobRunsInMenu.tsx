import { FolderIcon } from "../../icons";
import { RowMenu } from "./RowMenu";
import { RowMenuItem } from "./RowMenuItem";
import { ProjectPickList } from "./ProjectPickList";
import type { DuplicateMode } from "../../../jobsFormat";
import { PROJECTS_WITHOUT_SEARCH, type ProjectOption } from "../../../projectOptions";

const WORKS_ON: { value: DuplicateMode; label: string; recap: string }[] = [
  { value: "none", label: "The project itself", recap: "" },
  { value: "copy", label: "A fresh copy of it", recap: "copy" },
  { value: "worktree", label: "A Git worktree of it", recap: "worktree" },
];

const HEADER_CLASS =
  "px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]";

// Where the job runs, as one button: the projects in scope (none = standalone,
// in the home folder) or every project, later ones included, and, once there's
// a project, whether each run works on the project itself or a throwaway copy
// of it. Only the projects scroll, so the other choices are always in view.
export function JobRunsInMenu({
  targets,
  onTargets,
  everyProject,
  onEveryProject,
  everyProjectProblem,
  options,
  lockedScope,
  duplicateMode,
  onDuplicateMode,
  canDuplicate,
  startOpen,
  startFocused,
}: {
  targets: string[];
  onTargets: (targets: string[]) => void;
  everyProject: boolean;
  onEveryProject: (on: boolean) => void;
  // Why it can't run in every project; null when it can.
  everyProjectProblem: string | null;
  options: ProjectOption[];
  // Shown in place of the project list for a scope it can't rewrite.
  lockedScope?: string;
  duplicateMode: DuplicateMode;
  onDuplicateMode: (mode: DuplicateMode) => void;
  canDuplicate: boolean;
  startOpen?: number;
  startFocused?: boolean;
}) {
  const scope = lockedScope ?? (everyProject ? "Every project" : projectsSummary(targets, options));
  const recap = canDuplicate ? WORKS_ON.find((o) => o.value === duplicateMode)?.recap : "";
  const picked = everyProject ? [] : targets;
  const toggle = (v: string) => onTargets(picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v]);

  return (
    <RowMenu
      variant="pill"
      icon={<FolderIcon size={13} />}
      label={recap ? `${scope} · ${recap}` : scope}
      ariaLabel={`Runs in ${scope}`}
      tallest={400}
      startOpen={startOpen}
      startFocused={startFocused}
      menuClassName={`flex flex-col overflow-hidden ${
        !lockedScope && options.length > PROJECTS_WITHOUT_SEARCH
          ? "h-[400px] w-[min(280px,calc(100vw-32px))]"
          : "w-max min-w-[240px] max-w-[min(360px,calc(100vw-32px))]"
      }`}
    >
      {(close) => (
        <>
          {lockedScope ? (
            <div className="shrink-0 p-1">
              <div className={HEADER_CLASS}>Runs in</div>
              <p className="px-2.5 py-1.5 text-[13px] text-[var(--text-secondary)]">{lockedScope}</p>
            </div>
          ) : (
            <>
              <ProjectPickList header="Runs in" options={options} picked={picked} onPick={toggle} />
              <div className="shrink-0 border-t border-[var(--border)] p-1">
                <RowMenuItem
                  label="Every project"
                  hint={everyProjectProblem ?? "Also the ones you add later"}
                  active={everyProject}
                  disabled={everyProjectProblem !== null}
                  onClick={() => onEveryProject(!everyProject)}
                />
              </div>
              {!everyProject && targets.length === 0 && (
                <p className="shrink-0 border-t border-[var(--border)] px-3.5 pb-2.5 pt-2 text-[11.5px] leading-snug text-[var(--text-muted)]">
                  With none picked it runs standalone, in your home folder.
                </p>
              )}
            </>
          )}
          {canDuplicate && (
            <div className="shrink-0 border-t border-[var(--border)] p-1">
              <div className={HEADER_CLASS}>Works on</div>
              {WORKS_ON.map((o) => (
                <RowMenuItem
                  key={o.value}
                  label={o.label}
                  active={o.value === duplicateMode}
                  onClick={() => {
                    onDuplicateMode(o.value);
                    close();
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}
    </RowMenu>
  );
}

// "Standalone", the one project's name, or "3 projects".
function projectsSummary(value: string[], options: ProjectOption[]): string {
  if (value.length === 0) return "Standalone";
  if (value.length === 1) return options.find((o) => o.value === value[0])?.label ?? value[0];
  return `${value.length} projects`;
}
