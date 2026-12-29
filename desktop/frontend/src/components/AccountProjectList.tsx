import { useMemo, useState } from "react";
import type { AccountProject } from "../accountProjects";
import { ProjectPickList } from "./project-detail/jobs/ProjectPickList";

interface AccountProjectListProps {
  account: string;
  projects: AccountProject[];
  onToggle: (project: string, on: boolean) => void;
}

/** The projects an account's row opens, those that already used it first. The
 *  order holds while the list is open, so a tick doesn't move its row. */
export function AccountProjectList({ account, projects, onToggle }: AccountProjectListProps) {
  const [first] = useState(() => new Set(projects.filter((p) => p.on).map((p) => p.name)));
  const options = useMemo(
    () =>
      [...projects.filter((p) => first.has(p.name)), ...projects.filter((p) => !first.has(p.name))].map((p) => ({
        value: p.name,
        label: p.label,
      })),
    [projects, first],
  );
  const byName = new Map(projects.map((p) => [p.name, p]));
  return (
    <ProjectPickList
      header={`Projects that always use ${account}`}
      options={options}
      picked={projects.filter((p) => p.on).map((p) => p.name)}
      onPick={(name) => onToggle(name, !byName.get(name)?.on)}
      detailOf={(name) => (byName.get(name)?.on ? undefined : byName.get(name)?.uses)}
    />
  );
}
