import { useMemo } from "react";
import { codexAccountProjects, codexChoiceOffAccount } from "../accountProjects";
import type { MachineCodexAccounts } from "../peer/hostCodex";
import { useAppStore } from "../store/app";
import { pickCodexAccount } from "../store/codexAccountPick";
import { codexAccountLabel } from "../store/codexAccounts";
import { AccountProjectsMenu } from "./AccountProjectsMenu";

interface CodexAccountProjectsProps {
  id: string;
  // The paired machine's slug; null for this computer.
  host: string | null;
  machine: MachineCodexAccounts;
}

/** The projects that always use a Codex account, to change from its row. */
export function CodexAccountProjects({ id, host, machine }: CodexAccountProjectsProps) {
  const projects = useAppStore((s) => s.projects);
  const list = useMemo(
    () => codexAccountProjects(id, host, projects, machine.accounts, (a) => codexAccountLabel(a, machine)),
    [id, host, projects, machine],
  );

  const toggle = (name: string, on: boolean) => {
    const project = projects.find((p) => p.name === name);
    if (project) void pickCodexAccount(name, on ? id : codexChoiceOffAccount(project, projects, machine.accounts));
  };

  return <AccountProjectsMenu account={codexAccountLabel(id, machine)} projects={list} onToggle={toggle} />;
}
