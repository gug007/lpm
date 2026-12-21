import { useEffect } from "react";
import type { MachineCodexAccounts } from "../peer/hostCodex";
import { peerSlugOf } from "../peer/markers";
import { useCodexAccountsStore, useMachineCodexAccounts } from "../store/codexAccounts";

// The Codex accounts of one computer: this one, or the paired one `host` names.
// Read again whenever something starts showing them. Null while they load, and
// from a machine too old to have them.
export function useCodexAccountsOn(host: string | null, enabled = true): MachineCodexAccounts | null {
  const load = useCodexAccountsStore((s) => s.load);
  useEffect(() => {
    if (enabled) void load(host);
  }, [host, load, enabled]);
  return useMachineCodexAccounts(host);
}

// The same for the computer a project is on.
export function useCodexAccountsOf(projectName: string | null): MachineCodexAccounts | null {
  return useCodexAccountsOn(peerSlugOf(projectName), projectName !== null);
}

// The same, read only the first time, which suits views shown often, like a
// tab's hover card.
export function useKnownCodexAccountsOf(projectName: string): MachineCodexAccounts | null {
  const host = peerSlugOf(projectName);
  const known = useMachineCodexAccounts(host);
  useCodexAccountsOn(host, known === null);
  return known;
}
