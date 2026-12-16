import { useEffect, useState } from "react";
import { PageErrors } from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import { usePageErrorCounts } from "../../store/pageErrors";
import type { PageErrorList } from "./pageErrors";

/** How many errors the tab's page has had, kept current by the app. Asked for
 *  once, as a page that outlived a reload already has its own. */
export function usePageErrorCount(id: string): number {
  useEffect(() => {
    const { setCount } = usePageErrorCounts.getState();
    let told = false;
    const stop = EventsOn("browser-errors-changed", (p?: { id: string; count: number }) => {
      if (p?.id !== id) return;
      told = true;
      setCount(id, p.count);
    });
    PageErrors(id).then(
      (list) => !told && setCount(id, list?.errors.length ?? 0),
      () => {},
    );
    return () => {
      told = true;
      stop();
    };
  }, [id]);
  return usePageErrorCounts((s) => s.counts[id] ?? 0);
}

/** The errors themselves, read while their list is open and again whenever the
 *  page reports more. */
export function usePageErrorList(id: string): PageErrorList | null {
  const [list, setList] = useState<PageErrorList | null>(null);
  useEffect(() => {
    let closed = false;
    let asked = 0;
    const read = () => {
      const ask = ++asked;
      PageErrors(id).then(
        (next) => !closed && ask === asked && setList(next),
        () => {},
      );
    };
    read();
    const stop = EventsOn("browser-errors-changed", (p?: { id: string }) => p?.id === id && read());
    return () => {
      closed = true;
      stop();
    };
  }, [id]);
  return list;
}
