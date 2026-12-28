const driven = new Map<string, number>();

/** Runs `drive`, which goes through something in the agent's terminal key by key,
 *  such as its /rewind or /status: nobody else's to close until it's done. */
export async function driving<T>(terminalId: string, drive: () => Promise<T>): Promise<T> {
  driven.set(terminalId, (driven.get(terminalId) ?? 0) + 1);
  try {
    return await drive();
  } finally {
    const others = driven.get(terminalId)! - 1;
    if (others > 0) driven.set(terminalId, others);
    else driven.delete(terminalId);
  }
}

export const isDriven = (terminalId: string): boolean => driven.has(terminalId);
