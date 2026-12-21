import { SetCodexAccount } from "../../bridge/commands";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { toast } from "../notifications/toast";
import { peerSlugOf } from "../peer/markers";
import { useAppStore } from "./app";
import { codexAccountLabel, codexAccountsOn, useCodexAccountsStore } from "./codexAccounts";

// Sets the account a project's new Codex sessions use: an account's id, "" for
// the main login, or null to go by its parent's. Sessions already running keep
// the login they started with, so the toast speaks of new ones.
export async function pickCodexAccount(name: string, account: string | null): Promise<void> {
  const project = displayNameForProjectName(name, useAppStore.getState().projects);
  try {
    await SetCodexAccount(name, account);
  } catch (err) {
    toast.error(`Failed to change the Codex account for ${project}: ${String(err)}`);
    return;
  }
  const host = peerSlugOf(name);
  // Which projects use each account has changed; the toast doesn't wait for it.
  void useCodexAccountsStore.getState().load(host);
  const choice =
    account === null
      ? "its parent's choice"
      : account === ""
        ? "your main login"
        : codexAccountLabel(account, codexAccountsOn(host));
  toast.success(`New Codex sessions in ${project} use ${choice}`);
}
