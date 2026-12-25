import { MailAccountAdd, MailAccountRemove, MailAccounts, MailAccountUses } from "../../../bridge/commands";
import type { MachineRun } from "./machineCommands";
import { readMailUses, type MailUses } from "./mailUses";

// A mail account automations on a machine can start from (mail_accounts.rs).
// Its app password goes in once and is never read back.
export interface MailAccount {
  id: string;
  name: string;
  address: string;
  // "off" while no automation on the machine listens to it.
  state: "off" | "connecting" | "listening" | "problem";
  problem?: string | null;
  // The problem is its app password, so a new one fixes it. Absent from a build
  // that doesn't tell.
  signInAgain?: boolean;
}

export interface MailCommands {
  list: () => Promise<MailAccount[]>;
  // Signs in once with the app password before keeping it. The address of an
  // account that's there already gets a new password and name.
  add: (name: string, address: string, password: string) => Promise<MailAccount>;
  remove: (id: string) => Promise<void>;
  // Fails rather than answers "none" when it can't tell, as on a computer whose
  // lpm is from before it could.
  uses: () => Promise<MailUses>;
}

const accounts = (value: unknown): MailAccount[] => (Array.isArray(value) ? (value as MailAccount[]) : []);

export const LOCAL_MAIL: MailCommands = {
  list: () => MailAccounts().then(accounts),
  add: (name, address, password) => MailAccountAdd(name, address, password),
  remove: (id) => MailAccountRemove(id),
  uses: () => MailAccountUses().then(readMailUses),
};

export function peerMail(run: MachineRun): MailCommands {
  return {
    list: () => run("mail_accounts").then(accounts),
    add: (name, address, password) => run("mail_account_add", { name, address, password }),
    remove: (id) => run("mail_account_remove", { id }).then(() => undefined),
    uses: () => run("mail_account_uses").then(readMailUses),
  };
}
