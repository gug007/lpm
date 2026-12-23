import { toast } from "../notifications/toast";
import { SetClaudeAccountChoice } from "../../bridge/commands";
import { accountLabel } from "../claudePoolText";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { listPhrase } from "../cronDescribe";
import { peerSlugOf } from "../peer/markers";
import { projectsText } from "../projectsText";
import type { ClaudeAccount, ClaudeAccountChoice } from "../types";
import { useAccountsStore } from "./accounts";
import { useAppStore } from "./app";
import { useClaudePoolStore } from "./claudePool";
import { useMachineClaudeStore } from "./machineClaude";

// `accounts` are the project's machine's, when that isn't this Mac.
function choiceText(choice: ClaudeAccountChoice, accounts?: ClaudeAccount[]): string {
  switch (choice.kind) {
    case "parent":
      return "its parent's choice";
    case "main":
      return "your main accounts";
    case "pin":
      return choice.id === "" ? "your main login" : accountLabel(choice.id, null, accounts);
    case "list":
      return choice.ids.map((id) => accountLabel(id, null, accounts)).join(", then ");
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
  let accounts: ClaudeAccount[] | undefined;
  if (machine) {
    const found = await useMachineClaudeStore.getState().load(machine).catch(() => null);
    accounts = found?.accounts;
  } else {
    void useAccountsStore.getState().refreshStatuses();
    void useClaudePoolStore.getState().hydrate();
  }
  toast.success(`New Claude sessions in ${projectsText(changed, projects)} use ${choiceText(choice, accounts)}`);
  return changed;
}

// The accounts of this Mac, or of the paired machine `machine`.
export function openClaudeAccountSettings(machine: string | null = null): void {
  const { setSettingsTab, setView, openMachineSettings } = useAppStore.getState();
  if (machine) openMachineSettings(machine);
  else setView("settings");
  setSettingsTab("accounts");
}
