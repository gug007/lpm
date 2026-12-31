import type { DiskPlace, LeftAlone } from "./diskItems";
import { prefixName } from "./peer/markers";
import { sleep } from "./sleep";
import { useAppStore } from "./store/app";
import { useDisk } from "./store/disk";

// A service can take a moment to end after it was told to.
const ONCE_MORE_MS = 2_000;

/** Stops the services that keep `place` in use, as their project's Stop does, and
 *  looks at only this place again. */
export async function stopServices(place: LeftAlone): Promise<void> {
  const { machine, lookAgain } = useDisk.getState();
  for (const name of place.services ?? []) {
    await useAppStore.getState().stopProject(machine ? prefixName(machine, name) : name);
  }
  const isHere = () => useDisk.getState().machine === machine;
  const again: DiskPlace = { id: place.id, name: place.name };
  if (!isHere()) return;
  await lookAgain(again);
  if (!useDisk.getState().left.some((l) => l.id === place.id && l.inUse)) return;
  await sleep(ONCE_MORE_MS);
  if (isHere()) await lookAgain(again);
}
