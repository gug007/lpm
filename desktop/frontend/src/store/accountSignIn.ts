import { create } from "zustand";
import type { AccountTool } from "../accountTools";
import { MAIN_LOGIN } from "../claudePoolText";
import type { MachineClaudeAccounts } from "../peer/hostClaude";
import type { MachineCodexAccounts } from "../peer/hostCodex";

export interface AccountSignIn {
  tool: AccountTool;
  // The paired machine the account is on; null for this computer.
  host: string | null;
  account: { id: string; label: string };
  answer: (signedIn: boolean) => void;
}

/** The sign-in window opened from somewhere other than Settings, over whatever
 *  is on screen. */
export const useAccountSignIn = create<{ asked: AccountSignIn | null }>(() => ({ asked: null }));

/** Opens an account's sign-in window; whether it was signed in once it closed. */
export function signInToAccount(
  tool: AccountTool,
  host: string | null,
  account: { id: string; label: string },
): Promise<boolean> {
  closeAccountSignIn(false);
  return new Promise((answer) => useAccountSignIn.setState({ asked: { tool, host, account, answer } }));
}

export function closeAccountSignIn(signedIn: boolean): void {
  const { asked } = useAccountSignIn.getState();
  if (!asked) return;
  useAccountSignIn.setState({ asked: null });
  asked.answer(signedIn);
}

type ClaudeLogins = Pick<MachineClaudeAccounts, "accounts" | "statuses" | "replacesLogins">;

/** Whether a Claude account is signed out and can be signed in from here: a
 *  paired machine on an older lpm can't sign its main login in for another. */
export function claudeNeedsSignIn(host: string | null, machine: ClaudeLogins | null | undefined, id: string): boolean {
  if (!machine || machine.statuses[id]?.signedIn !== false) return false;
  return id === MAIN_LOGIN ? !host || !!machine.replacesLogins : machine.accounts.some((a) => a.id === id);
}

export function codexNeedsSignIn(machine: MachineCodexAccounts | null, id: string): boolean {
  if (!machine || machine.statuses[id]?.signedIn !== false) return false;
  return id === MAIN_LOGIN || machine.accounts.some((a) => a.id === id);
}
