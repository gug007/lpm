import { useCallback, useEffect, useRef, useState } from "react";
import { readWaiting, waitOn } from "../diskApi";
import { onDiskChange } from "../diskEvents";
import { itemTitle } from "../diskItems";
import { saving } from "../diskSaving";
import { useDisk } from "../store/disk";

/** The places `machine` cleans once nothing uses them, and a way to add or drop
 *  one. None are known until it says, or when its lpm can't do that. */
export function useDiskWaiting(machine: string) {
  const [places, setPlaces] = useState<string[] | null>(null);
  const known = useRef<string[]>([]);

  useEffect(() => {
    let gone = false;
    const read = async () => {
      const now = await readWaiting(machine).catch(() => null);
      if (gone) return;
      setPlaces(now);
      if (!now) return;
      const { left, items, lookAgain } = useDisk.getState();
      // It was cleaned, or someone changed their mind.
      for (const id of known.current.filter((id) => !now.includes(id))) {
        void lookAgain({ id, name: placeName(id, left, items) });
      }
      known.current = now;
    };
    known.current = [];
    setPlaces(null);
    void read();
    const off = onDiskChange(machine, () => void read());
    return () => {
      gone = true;
      off();
    };
  }, [machine]);

  const wait = useCallback((place: string, on: boolean) => saving(waitOn(machine, place, on)), [machine]);

  return { places, wait };
}

type Named = { id: string; name: string; folder?: string | null; project?: string | null };

/** What the page calls the place `id`. */
export function placeName(id: string, left: readonly Named[], items: readonly Named[]): string {
  const own = id.slice(id.indexOf("/") + 1);
  const item = items.find((i) => i.id === id);
  if (item) return itemTitle(item);
  const known = left.find((l) => l.id === id) ?? items.find((i) => i.project && i.project === own);
  return known?.name ?? own;
}
