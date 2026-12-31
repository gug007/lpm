import { useTTSStore } from "../store/tts";

/** The tab a reading aloud came from, while one is going. */
export function useReadingTerminal(): string | null {
  return useTTSStore((s) => (s.status === "idle" ? null : (s.origin?.terminalId ?? null)));
}

type Reading = Pick<ReturnType<typeof useTTSStore.getState>, "status" | "origin">;

const fromTab = (s: Reading, terminalId: string | null) =>
  terminalId !== null && s.status !== "idle" && s.origin?.terminalId === terminalId;

/** Whether the reading aloud came from `terminalId`'s tab. */
export function useIsReading(terminalId: string | null): boolean {
  return useTTSStore((s) => fromTab(s, terminalId));
}

export const isReading = (terminalId: string): boolean => fromTab(useTTSStore.getState(), terminalId);
