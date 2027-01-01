import { useCallback, useEffect } from "react";
import { FindInBrowser } from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import { useFindOnPage, type PageFind } from "./useFindOnPage";

/** Finding text on the browser tab `id`'s page, while there's a page to search. */
export function usePageFind(id: string, onPage: boolean): PageFind {
  const ask = useCallback((query: string, step: number, stay: boolean) => FindInBrowser(id, query, step, stay), [id]);
  const find = useFindOnPage(ask, onPage);

  // The marks go with the page that had them.
  const isOpen = find.request > 0;
  const { again } = find;
  useEffect(() => {
    if (!isOpen) return;
    const loaded = (p?: { id: string; phase?: string }) => {
      if (p?.id === id && (!p.phase || p.phase === "done")) again();
    };
    const stops = [EventsOn("browser-loading", loaded), EventsOn("browser-url-changed", loaded)];
    return () => stops.forEach((stop) => stop());
  }, [id, isOpen, again]);

  return find;
}
