import { create } from "zustand";

const useDeliveries = create<Record<string, true>>(() => ({}));

// A message is on its way into the terminal: typed, but its Enter may still have
// to be taken.
export function noteDelivering(terminalId: string, delivering: boolean): void {
  if (delivering) useDeliveries.setState({ [terminalId]: true });
  else useDeliveries.setState(({ [terminalId]: _, ...rest }) => rest, true);
}

export const useDelivering = (terminalId: string): boolean => useDeliveries((s) => s[terminalId] ?? false);
