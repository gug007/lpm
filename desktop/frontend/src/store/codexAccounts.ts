import { create } from "zustand";
import { accountLabel, MAIN_LOGIN, MAIN_LOGIN_NAME } from "../claudePoolText";
import {
  readCodexAccounts,
  removeCodexAccount,
  saveCodexAccounts,
  type MachineCodexAccounts,
} from "../peer/hostCodex";
import type { CodexAccount } from "../types";

type CodexNames = Pick<MachineCodexAccounts, "accounts" | "mainLabel">;

// This computer's place among `machines`.
const HERE = "";

interface CodexAccountsState {
  // By computer: a paired one's slug, or HERE. One too old to have Codex
  // accounts never appears.
  machines: Record<string, MachineCodexAccounts>;
  load: (host: string | null) => Promise<void>;
  add: (host: string | null, label: string) => Promise<CodexAccount>;
  // The main login takes a name too, "" taking it away.
  rename: (host: string | null, id: string, label: string) => Promise<void>;
  remove: (host: string | null, id: string) => Promise<void>;
}

export const useCodexAccountsStore = create<CodexAccountsState>((set, get) => {
  const loading: Record<string, Promise<void>> = {};

  const read = async (host: string | null, key: string) => {
    try {
      const next = await readCodexAccounts(host);
      // A re-read that found nothing new keeps what views are keyed on.
      if (JSON.stringify(next) === JSON.stringify(get().machines[key])) return;
      set((s) => ({ machines: { ...s.machines, [key]: next } }));
    } catch {
      // Keep the last known accounts on a transient failure.
    }
  };

  // The list is read back after a change that failed too: it can have been
  // written before the failure. A read already under way may miss the change.
  const change = async (host: string | null, run: () => Promise<void>) => {
    try {
      await run();
    } finally {
      await loading[host ?? HERE];
      await get().load(host);
    }
  };

  return {
    machines: {},

    load: (host) => {
      const key = host ?? HERE;
      loading[key] ??= read(host, key).finally(() => delete loading[key]);
      return loading[key];
    },

    add: async (host, label) => {
      const account = { id: crypto.randomUUID(), label };
      await change(host, () => saveCodexAccounts(host, [...codexAccountsOn(host), account]));
      return account;
    },

    rename: (host, id, label) =>
      change(host, () =>
        saveCodexAccounts(
          host,
          codexAccountsOn(host).map((a) => (a.id === id ? { ...a, label } : a)),
          id === MAIN_LOGIN ? label : undefined,
        ),
      ),

    remove: (host, id) => change(host, () => removeCodexAccount(host, id)),
  };
});

export function codexMachine(host: string | null): MachineCodexAccounts | null {
  return useCodexAccountsStore.getState().machines[host ?? HERE] ?? null;
}

export function codexAccountsOn(host: string | null): CodexAccount[] {
  return codexMachine(host)?.accounts ?? [];
}

export function useMachineCodexAccounts(host: string | null): MachineCodexAccounts | null {
  return useCodexAccountsStore((s) => s.machines[host ?? HERE]) ?? null;
}

// An account of `machine` by name; "" is the main login, as a project's choice
// of it is.
export function codexAccountLabel(id: string, machine: CodexNames | null): string {
  if (!id || id === MAIN_LOGIN) return machine?.mainLabel || MAIN_LOGIN_NAME;
  return accountLabel(id, null, machine?.accounts ?? []);
}
