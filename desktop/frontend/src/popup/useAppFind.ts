import { useEffect, useState } from "react";
import { EventsOn } from "../../bridge/runtime";
import { onBrowserKeys } from "../browserKeys";
import { useFindOnPage } from "../components/browser/useFindOnPage";
import type { PageFinder } from "./popupTypes";

// A page draws what a refresh brought within these, its own requests included.
const DRAWN_AFTER_MS = [150, 1200];

/** Finding text on a mini app's page, while it's `onPage`. The frame hands over
 *  how to ask the page; `updatedAt` says when it was last given data. */
export function useAppFind(tabId: string, onPage: boolean, updatedAt: number | undefined) {
  const [finder, onFinder] = useState<PageFinder | null>(null);
  const find = useFindOnPage(finder?.ask ?? null, onPage);
  const { open, again } = find;
  const label = finder?.label;

  useEffect(() => {
    const stops = [
      onBrowserKeys(tabId, (key) => key === "find" && open()),
      EventsOn("browser-key", (p?: { id: string; act: string }) => {
        if (label && p?.id === label && p.act === "find") open();
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [tabId, label, open]);

  const isOpen = find.request > 0;
  useEffect(() => {
    if (!isOpen) return;
    const timers = DRAWN_AFTER_MS.map((ms) => setTimeout(() => again(true), ms));
    return () => timers.forEach(clearTimeout);
  }, [isOpen, updatedAt, finder, again]);

  return { find, onFinder };
}
