import { MailAccountAdd, MailAccountRemove, MailAccounts } from "../../../bridge/commands";
import type { MachineRun } from "./machineCommands";

// A mail account automations on a machine can start from (mail_accounts.rs).
// Its app password goes in once and is never read back.
export interface MailAccount {
  id: string;
  name: string;
  address: string;
  // "off" while no automation on the machine listens to it.
  state: "off" | "connecting" | "listening" | "problem";
  problem?: string | null;
}

export interface MailCommands {
  list: () => Promise<MailAccount[]>;
  // Signs in once with the app password before keeping it.
  add: (name: string, address: string, password: string) => Promise<MailAccount>;
  remove: (id: string) => Promise<void>;
}

const accounts = (value: unknown): MailAccount[] => (Array.isArray(value) ? (value as MailAccount[]) : []);

export const LOCAL_MAIL: MailCommands = {
  list: () => MailAccounts().then(accounts),
  add: (name, address, password) => MailAccountAdd(name, address, password),
  remove: (id) => MailAccountRemove(id),
};

export function peerMail(run: MachineRun): MailCommands {
  return {
    list: () => run("mail_accounts").then(accounts),
    add: (name, address, password) => run("mail_account_add", { name, address, password }),
    remove: (id) => run("mail_account_remove", { id }).then(() => undefined),
  };
}
