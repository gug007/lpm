import { toast } from "../notifications/toast";
import { SetClaudeAccountChoice } from "../../bridge/commands";
import { yourAccount } from "../claudePoolText";
import { accountChoiceText, mainAccountsText } from "../claudeProjectPool";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { listPhrase } from "../cronDescribe";
import { MACHINE } from "../machineWords";
import { peerSlugOf } from "../peer/markers";
import { projectsText } from "../projectsText";
import type { ClaudeAccountChoice } from "../types";
import { useAccountsStore } from "./accounts";
import { useAppStore } from "./app";
import { claudeAccountName, claudePoolOf } from "./claudeAccountName";
import { useClaudePoolStore } from "./claudePool";
import { useMachineClaudeStore } from "./machineClaude";

function choiceText(choice: ClaudeAccountChoice, nameOf: (id: string) => string): string {
  switch (choice.kind) {
    case "parent":
      return "its parent's choice";
    case "main":
      return "the same as Settings";
    case "pin":
      return yourAccount(accountChoiceText(choice, nameOf));
    case "list":
      return accountChoiceText(choice, nameOf);
  }
}

// Sets the choice for projects on one machine and returns those it was set for.
// Sessions already running keep the login they started with, so the toast
// speaks of new ones.
export async function setClaudeAccountChoice(names: string[], choice: ClaudeAccountChoice): Promise<string[]> {
  const { projects, holdProjectsRefresh } = useAppStore.getState();
  const release = holdProjectsRefresh();
  const results = await Promise.allSettled(names.map((name) => SetClaudeAccountChoice(name, choice)));
  release();
  const changed = names.filter((_, i) => results[i].status === "fulfilled");
  const failed = names.filter((_, i) => results[i].status === "rejected");
  if (failed.length > 0) {
    const reason = results.find((r) => r.status === "rejected")?.reason;
    const which = listPhrase(failed.map((name) => displayNameForProjectName(name, projects)));
    toast.error(`Failed to change the Claude account for ${which}: ${String(reason)}`);
  }
  if (changed.length === 0) return changed;
  const machine = peerSlugOf(changed[0]);
  if (machine) {
    await useMachineClaudeStore.getState().load(machine).catch(() => null);
  } else {
    void useAccountsStore.getState().refreshStatuses();
    void useClaudePoolStore.getState().hydrate();
  }
  const nameOf = (id: string) => claudeAccountName(changed[0], id);
  const where = machine ? ` on ${useMachineClaudeStore.getState().aliases[machine] ?? MACHINE.anotherMachine}` : "";
  const text = `New Claude sessions in ${projectsText(changed, projects)}${where} use ${choiceText(choice, nameOf)}`;
  if (choice.kind === "main") {
    toast.success(text, { description: `${mainAccountsText(claudePoolOf(changed[0]), nameOf)}.` });
  } else {
    toast.success(text);
  }
  return changed;
}

// The accounts of this Mac, or of the paired machine `machine`.
export function openClaudeAccountSettings(machine: string | null = null): void {
  const { setSettingsTab, setView, openMachineSettings } = useAppStore.getState();
  if (machine) openMachineSettings(machine);
  else setView("settings");
  setSettingsTab("accounts");
}
