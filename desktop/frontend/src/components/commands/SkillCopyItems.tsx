import { useMemo, useState } from "react";
import { Folder, FolderGit2, Globe } from "lucide-react";
import type { LpmCommand, LpmCommandLists } from "../../lpmCommands";
import { matchingProjects, PROJECTS_WITHOUT_SEARCH } from "../../projectOptions";
import { SearchIcon } from "../icons";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { copyProjects, namesTaken, type CopyPlace } from "./skillCopy";
import { SkillCopyRow } from "./SkillCopyRow";
import { useProjectSkillNames } from "./useProjectSkillNames";

interface SkillCopyItemsProps {
  targets: LpmCommand[];
  lists: LpmCommandLists;
  projectName: string;
  onCopy: (to: CopyPlace) => void;
}

/** The places skills made in lpm can be copied to: Global, this project and
 *  every other one, each saying when it has a skill with that name. */
export function SkillCopyItems({ targets, lists, projectName, onCopy }: SkillCopyItemsProps) {
  const [query, setQuery] = useState("");
  const projects = useMemo(() => copyProjects(projectName), [projectName]);
  const names = useProjectSkillNames(useMemo(() => projects.map((p) => p.value), [projects]));
  const shown = matchingProjects(projects, query);

  const toGlobal = targets.filter((c) => c.scope !== "global");
  const toProject = lists.project ? targets.filter((c) => c.scope !== "project") : [];
  const own = toGlobal.length + toProject.length > 0;

  return (
    <div className="min-w-[200px] max-w-[280px]">
      {toGlobal.length > 0 && (
        <SkillCopyRow
          icon={Globe}
          label="Global"
          skills={toGlobal}
          taken={namesTaken(lists, "global")}
          onCopy={() => onCopy({ scope: "global" })}
        />
      )}
      {toProject.length > 0 && (
        <SkillCopyRow
          icon={FolderGit2}
          label="This project"
          skills={toProject}
          taken={namesTaken(lists, "project")}
          onCopy={() => onCopy({ scope: "project", project: projectName })}
        />
      )}
      {projects.length > 0 && (
        <>
          {own && <ContextMenuSeparator />}
          {projects.length > PROJECTS_WITHOUT_SEARCH ? (
            <label className="flex items-center gap-2 px-3 py-1.5 text-[var(--text-muted)] [&>svg]:h-3 [&>svg]:w-3">
              <SearchIcon />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a project"
                aria-label="Find a project"
                spellCheck={false}
                autoFocus
                className="min-w-0 flex-1 bg-transparent text-[11.5px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
              />
            </label>
          ) : (
            <div className="px-3 pb-0.5 pt-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Projects
            </div>
          )}
          <div className="max-h-72 overflow-y-auto">
            {shown.map((p) => (
              <SkillCopyRow
                key={p.value}
                icon={Folder}
                label={p.label}
                skills={targets}
                taken={names[p.value]}
                onCopy={() => onCopy({ scope: "project", project: p.value })}
              />
            ))}
            {shown.length === 0 && (
              <p className="px-3 py-1.5 text-[11.5px] text-[var(--text-muted)]">No project matches.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
