import { peerSlugOf } from "../../peer/markers";

const MAX_READS = 6;

interface Lane {
  running: number;
  waiting: Array<() => void>;
}

// One lane per paired computer, so a slow one holds up only its own cards.
const lanes = new Map<string, Lane>();

/** Runs a card's chat read once fewer than MAX_READS are out to the paired
 *  computer `projectName` lives on; one here is read at once. */
export async function scheduleBoardRead(projectName: string, read: () => Promise<void>): Promise<void> {
  const key = peerSlugOf(projectName);
  if (!key) return read();
  const lane = lanes.get(key) ?? { running: 0, waiting: [] };
  lanes.set(key, lane);
  if (lane.running < MAX_READS) lane.running++;
  else await new Promise<void>((resolve) => lane.waiting.push(resolve));
  try {
    await read();
  } finally {
    const next = lane.waiting.shift();
    if (next) next();
    else if (--lane.running === 0) lanes.delete(key);
  }
}
