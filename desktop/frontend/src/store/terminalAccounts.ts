import { useEffect } from "react";
import { create } from "zustand";

interface TerminalAccountsState {
  // By terminal id; null for one that has none (an SSH project's).
  accounts: Record<string, string | null>;
  load: (terminalId: string) => void;
}

// The account of one agent each terminal was started for, as `ask` answers it.
// A terminal keeps its account for life (moving a tab to another account starts
// a new terminal), so each id is asked once, again only after a failed ask.
export function terminalAccounts(ask: (terminalId: string) => Promise<string | null>) {
  const asking = new Set<string>();

  const useStore = create<TerminalAccountsState>((set, get) => ({
    accounts: {},
    load: (terminalId) => {
      if (terminalId in get().accounts || asking.has(terminalId)) return;
      asking.add(terminalId);
      ask(terminalId)
        .then((account) => set((s) => ({ accounts: { ...s.accounts, [terminalId]: account || null } })))
        .catch(() => {})
        .finally(() => asking.delete(terminalId));
    },
  }));

  // The account a terminal's sessions run as; undefined until known, and for a
  // terminal that has none.
  const useAccount = (terminalId: string | null): string | undefined => {
    const account = useStore((s) => (terminalId ? s.accounts[terminalId] : undefined));
    const load = useStore((s) => s.load);
    useEffect(() => {
      if (terminalId) load(terminalId);
    }, [terminalId, load]);
    return account ?? undefined;
  };

  return { useStore, useAccount };
}
