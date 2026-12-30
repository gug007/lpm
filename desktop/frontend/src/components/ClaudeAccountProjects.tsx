import { useMemo } from "react";
import { choiceOffAccount, claudeAccountProjects } from "../accountProjects";
import { useAppStore } from "../store/app";
import { setClaudeAccountChoice } from "../store/claudeAccountPin";
import { pickClaudeAccount } from "../store/claudeAccountPick";
import { AccountProjectsMenu } from "./AccountProjectsMenu";

interface ClaudeAccountProjectsProps {
  id: string;
  // The paired machine's slug; null for this computer.
  host: string | null;
  nameOf: (id: string) => string;
}

/** The projects that always use an added Claude account, to change from its row. */
export function ClaudeAccountProjects({ id, host, nameOf }: ClaudeAccountProjectsProps) {
  const projects = useAppStore((s) => s.projects);
  const list = useMemo(() => claudeAccountProjects(id, host, projects, nameOf), [id, host, projects, nameOf]);

  const toggle = (name: string, on: boolean) => {
    const project = projects.find((p) => p.name === name);
    if (!project) return;
    if (on) void pickClaudeAccount([name], { kind: "pin", id });
    else void setClaudeAccountChoice([name], choiceOffAccount(project, projects));
  };

  return <AccountProjectsMenu account={nameOf(id)} projects={list} onToggle={toggle} />;
}
