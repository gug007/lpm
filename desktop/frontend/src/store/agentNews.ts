import { create } from "zustand";

// The tab whose agent's news the reader opened, from a notification: its chat
// shows what's new, not where they left it. A chat that isn't opened within a
// minute, since its tab shows the terminal, opens later as any other does.
const KEEP_MS = 60_000;

interface AgentNewsStore {
  opened: { terminalId: string; at: number } | null;
}

export const useAgentNews = create<AgentNewsStore>(() => ({ opened: null }));

/** Whether this tab's news waits to be shown. */
export const newsOpened = ({ opened }: AgentNewsStore, terminalId: string): boolean =>
  opened?.terminalId === terminalId && Date.now() - opened.at < KEEP_MS;

export const newsShown = () => useAgentNews.setState({ opened: null });

export const openNews = (terminalId: string) => useAgentNews.setState({ opened: { terminalId, at: Date.now() } });
