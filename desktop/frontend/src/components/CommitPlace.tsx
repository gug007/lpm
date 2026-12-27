import { DETACHED_HEAD, useBranchName } from "../hooks/useBranchName";
import { useAppStore } from "../store/app";
import { SourceControlIcon } from "./icons";
import { displayNameForProjectName } from "./ProjectNameDisplay";

interface CommitPlaceProps {
  projectName: string;
  projectPath: string;
}

/** Beside a commit dialog's title: the project and the branch the commit goes to. */
export function CommitPlace({ projectName, projectPath }: CommitPlaceProps) {
  const project = useAppStore((s) => displayNameForProjectName(projectName, s.projects));
  const branch = useBranchName(projectPath);
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
      <span className="max-w-[45%] shrink-0 truncate font-medium" title={project}>
        {project}
      </span>
      {branch && (
        <>
          <span aria-hidden className="shrink-0 text-[var(--text-muted)]">
            ·
          </span>
          <span className="shrink-0">
            <SourceControlIcon size={12} />
          </span>
          <span className={`min-w-0 truncate ${branch === DETACHED_HEAD ? "" : "font-mono"}`} title={branch}>
            {branch}
          </span>
        </>
      )}
    </span>
  );
}
