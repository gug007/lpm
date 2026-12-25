import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { toast } from "./toast";

export interface KeptNotices<T> {
  /** Says the backend's list changed. */
  event: string;
  list: () => Promise<T[]>;
  /** The id of its toast. */
  idOf: (notice: T) => string;
  /** One whose words changed is shown again. */
  wordsOf?: (notice: T) => string;
  show: (notice: T, toast: { id: string; onClose: () => void }) => void;
  /** The person closed it, which is for good. */
  close: (notice: T) => Promise<unknown>;
  /** A toast that isn't shown counts as closed, so nothing is shown while it's false. */
  allowed?: () => boolean;
}

// Shows each notice on a list the backend keeps until it is no longer on it or
// the person closes it. A reload shows it again. `kept` has to stay the same one.
export function useKeptNotices<T>(kept: KeptNotices<T>): void {
  useEffect(() => {
    const shown = new Map<string, string>();
    let gone = false;
    const wordsOf = (notice: T) => kept.wordsOf?.(notice) ?? "";

    const show = (notice: T) => {
      const id = kept.idOf(notice);
      shown.set(id, wordsOf(notice));
      kept.show(notice, {
        id,
        onClose: () => {
          if (shown.delete(id)) void kept.close(notice).catch(() => undefined);
        },
      });
    };
    const refresh = async () => {
      const notices = await kept.list().catch(() => null);
      if (!notices || gone) return;
      const ids = new Set(notices.map(kept.idOf));
      for (const id of [...shown.keys()]) {
        if (ids.has(id)) continue;
        shown.delete(id);
        toast.dismiss(id);
      }
      if (kept.allowed?.() === false) return;
      notices.filter((n) => shown.get(kept.idOf(n)) !== wordsOf(n)).forEach(show);
    };

    void refresh();
    const off = EventsOn(kept.event, () => void refresh());
    return () => {
      gone = true;
      off();
    };
  }, [kept]);
}
