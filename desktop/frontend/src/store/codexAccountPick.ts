import { SetCodexAccount } from "../../bridge/commands";
import { MAIN_LOGIN, yourAccount } from "../claudePoolText";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { toast } from "../notifications/toast";
import { peerSlugOf } from "../peer/markers";
import { codexNeedsSignIn, signInToAccount } from "./accountSignIn";
import { useAppStore } from "./app";
import { codexAccountLabel, codexMachine, useCodexAccountsStore } from "./codexAccounts";

/** Signs the account in when it is signed out; false when that was called off. */
export async function codexSignedInFirst(host: string | null, id: string): Promise<boolean> {
  const machine = codexMachine(host);
  if (!codexNeedsSignIn(machine, id)) return true;
  return signInToAccount("codex", host, { id, label: codexAccountLabel(id, machine) });
}

// Sets the account a project's new Codex sessions use: an account's id, "" for
// the main login, or null to go by its parent's. Sessions already running keep
// the login they started with, so the toast speaks of new ones. An account that
// is signed out is signed in before the project changes.
export async function pickCodexAccount(name: string, account: string | null): Promise<void> {
  const project = displayNameForProjectName(name, useAppStore.getState().projects);
  const host = peerSlugOf(name);
  if (account !== null && !(await codexSignedInFirst(host, account || MAIN_LOGIN))) return;
  try {
    await SetCodexAccount(name, account);
  } catch (err) {
    toast.error(`Failed to change the Codex account for ${project}: ${String(err)}`);
    return;
  }
  // Which projects use each account has changed; the toast doesn't wait for it.
  void useCodexAccountsStore.getState().load(host);
  const choice =
    account === null
      ? "its parent's choice"
      : yourAccount(codexAccountLabel(account, codexMachine(host)));
  toast.success(`New Codex sessions in ${project} use ${choice}`);
}
