import {
  CodexAccounts,
  PeerInvoke,
  RemoveCodexAccount,
  SaveCodexAccounts,
  StartCodexLogin,
} from "../../bridge/commands";
import { normalizeAccounts, normalizeStatuses, normalizeUsage, type ClaudeAccountStatus } from "../store/accounts";
import type { CodexAccount } from "../types";
import { prefixName } from "./markers";
import { routedInvoke } from "./route";

// The Codex accounts of one computer, as its codex_accounts.rs answers.
export interface MachineCodexAccounts {
  accounts: CodexAccount[];
  // By account id; the main login's is "default".
  statuses: Record<string, ClaudeAccountStatus>;
  // Which projects use each account, by display name.
  usage: Record<string, string[]>;
  // Its shell profile sets CODEX_HOME, which terminals follow over an account.
  profileHome: boolean;
}

// Each of these works on this computer, or on the paired one `host` names. One
// too old for Codex accounts fails the read.
export async function readCodexAccounts(host: string | null): Promise<MachineCodexAccounts> {
  const raw = host ? await PeerInvoke(host, "codex_accounts", {}) : await CodexAccounts();
  return {
    accounts: normalizeAccounts(raw),
    statuses: normalizeStatuses(raw),
    usage: normalizeUsage(raw),
    profileHome: (raw as { profileHome?: unknown } | null)?.profileHome === true,
  };
}

export async function saveCodexAccounts(host: string | null, accounts: CodexAccount[]): Promise<void> {
  await (host ? PeerInvoke(host, "save_codex_accounts", { accounts }) : SaveCodexAccounts(accounts));
}

export async function removeCodexAccount(host: string | null, id: string): Promise<void> {
  await (host ? PeerInvoke(host, "remove_codex_account", { id }) : RemoveCodexAccount(id));
}

// A paired machine's sign-in runs there and is attached here. It goes by a
// code, as Codex's sign-in page only answers a browser on its own computer.
export function startCodexLogin(host: string | null, accountId: string): Promise<string> {
  if (!host) return StartCodexLogin(accountId);
  const args = { accountId, device: true, machine: prefixName(host, "") };
  return routedInvoke("start_codex_login", args) as Promise<string>;
}
