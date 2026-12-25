import { create } from "zustand";
import type { MailAccount } from "../components/settings/mailCommands";
import { machineCommands } from "../components/settings/machineCommands";

// The mail accounts each computer's automations can start from: a connected
// one's slug, or null for this one. Null accounts are a computer that can't say:
// it isn't connected, or its lpm is too old to be asked.
export interface MailStatusState {
  accounts: Record<string, MailAccount[] | null>;
  refresh: (host: string | null) => Promise<void>;
}

const machineKey = (host: string | null) => host ?? "";

export const useMailStatus = create<MailStatusState>((set) => ({
  accounts: {},
  refresh: async (host) => {
    const found = await machineCommands(host).mail.list().catch(() => null);
    set((state) => ({ accounts: { ...state.accounts, [machineKey(host)]: found } }));
  },
}));

// Undefined until first asked.
export function mailAccountsOf(
  state: MailStatusState,
  host: string | null,
): MailAccount[] | null | undefined {
  return state.accounts[machineKey(host)];
}
