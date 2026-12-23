import { create } from "zustand";
import { needsAllowing } from "../claudeOrgAccount";
import { MAIN_LOGIN, accountLabel } from "../claudePoolText";
import { projectAccount } from "../claudeProjectPool";
import { jobDefaultAccount, type JobScope } from "../jobAccount";
import type { MachineClaudeAccounts } from "../peer/hostClaude";
import { peerSlugOf } from "../peer/markers";
import { useAccountsStore } from "./accounts";
import { useAppStore } from "./app";
import { useClaudePoolStore } from "./claudePool";
import { useMachineClaudeStore } from "./machineClaude";
import { getSettings } from "./settings";

// What would run on the account: projects' new sessions, one conversation
// moving over, or an automation.
export type OrgAccountUse = { kind: "project"; projectNames: string[] } | { kind: "tab" } | { kind: "automation" };

export interface OrgAccountQuestion {
  // The account's name.
  account: string;
  use: OrgAccountUse;
  answer: (yes: boolean) => void;
}

export const useOrgAccountQuestion = create<{ question: OrgAccountQuestion | null }>(() => ({ question: null }));

type Machine = Pick<MachineClaudeAccounts, "accounts" | "pool" | "askOrg">;

// A paired machine's accounts by its slug, or this Mac's.
function accountsOn(slug: string | null): Machine | undefined {
  if (slug) return useMachineClaudeStore.getState().machines[slug];
  return {
    accounts: useAccountsStore.getState().accounts,
    pool: useClaudePoolStore.getState().pool,
    askOrg: getSettings().askOrgAccount,
  };
}

// An account already allowed to take turns is no news. `useOn` says what would
// start using it there, or null when that already does.
function ask(
  slug: string | null,
  account: string,
  useOn: (machine: Machine) => OrgAccountUse | null,
): Promise<boolean> {
  const machine = accountsOn(slug);
  const pool = machine?.pool;
  if (!machine || !pool || machine.askOrg === false || !needsAllowing(pool, account)) return Promise.resolve(true);
  const use = useOn(machine);
  if (!use) return Promise.resolve(true);
  answerOrgAccountQuestion(false);
  return new Promise((answer) => {
    useOrgAccountQuestion.setState({
      question: { account: accountLabel(account, pool, machine.accounts), use, answer },
    });
  });
}

const registered = (machine: Machine) => machine.accounts.map((a) => a.id);

/** Whether to go on and use `account` in the projects, all on one machine, for
 *  their new sessions or one conversation. An account that can bill the
 *  organization it belongs to is asked about first, once, for the projects whose
 *  sessions don't run on it anyway. */
export function okToUseAccount(projectNames: string[], account: string, kind: "project" | "tab"): Promise<boolean> {
  return ask(peerSlugOf(projectNames[0]), account, (machine) => {
    const projects = useAppStore.getState().projects;
    const joining = projectNames.filter((name) => {
      const project = projects.find((p) => p.name === name);
      const now = project ? projectAccount(project, projects, machine.pool, registered(machine)) : null;
      return (now ?? MAIN_LOGIN) !== account;
    });
    if (joining.length === 0) return null;
    return kind === "tab" ? { kind } : { kind, projectNames: joining };
  });
}

/** Whether to go on and save an automation on the machine `host` (null for this
 *  Mac) with an account of its own (`""` is the main login). One it ran on
 *  before, or that its projects use anyway, is no news. */
export function okToAutomateOn(
  host: string | null,
  choice: string,
  saved: string | null,
  scope: JobScope,
): Promise<boolean> {
  const account = choice || MAIN_LOGIN;
  return ask(host, account, (machine) =>
    choice === saved || account === jobDefaultAccount(scope, useAppStore.getState().projects, registered(machine))
      ? null
      : { kind: "automation" },
  );
}

export function answerOrgAccountQuestion(yes: boolean): void {
  const { question } = useOrgAccountQuestion.getState();
  if (!question) return;
  useOrgAccountQuestion.setState({ question: null });
  question.answer(yes);
}
