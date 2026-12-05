import { interactiveSessions } from "../components/InteractivePane";
import { bufferLines } from "../components/terminal/consoleActions";

const POLL_MS = 60;

/** The rows an agent's terminal shows now. */
export function screenRows(terminalId: string): string[] {
  const term = interactiveSessions.get(terminalId)?.term;
  if (!term) return [];
  const top = term.buffer.active.baseY;
  return bufferLines(term, top, top + term.rows);
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** `read`'s first truthy answer, or null once `within` ms have gone by. */
export async function until<T>(read: () => T | null | undefined | false, within: number): Promise<T | null> {
  const end = Date.now() + within;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > end) return null;
    await sleep(POLL_MS);
  }
}
