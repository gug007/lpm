import { useEffect } from "react";
import { announceFresh } from "../gallery/galleryNews";
import { freshItems } from "../gallery/galleryModel";
import { watchConnectedPeers } from "../peer/route";
import { useGalleryStore } from "../store/gallery";

// explaincast writes its videos outside lpm, so the list is read again rather
// than told: often while a Gallery is on screen, now and then otherwise.
const SHOWN_MS = 10_000;
const HIDDEN_MS = 60_000;

function reload(): void {
  if (!document.hidden) void useGalleryStore.getState().load();
}

/** Keeps what agents made on this computer and every connected paired one
 *  current, for the sidebar's Gallery row. */
export function useGallerySync(): void {
  useEffect(() => {
    void useGalleryStore.getState().load();
    const offPeers = watchConnectedPeers((peers) => {
      useGalleryStore.setState({ peers });
      void useGalleryStore.getState().load();
    });
    window.addEventListener("focus", reload);
    const timer = setInterval(reload, HIDDEN_MS);
    let known: Set<string> | null = null;
    const offNews = useGalleryStore.subscribe((s, prev) => {
      if (!s.loaded || s.byMachine === prev.byMachine) return;
      const items = Object.values(s.byMachine).flat();
      const fresh = known ? freshItems(known, items, Math.floor(Date.now() / 1000)) : [];
      known = new Set(items.map((i) => i.path));
      if (fresh.length > 0 && !s.onScreen) announceFresh(fresh);
    });
    return () => {
      offNews();
      offPeers();
      window.removeEventListener("focus", reload);
      clearInterval(timer);
    };
  }, []);
}

/** While a Gallery page is on screen: read often, and what it shows is seen. */
export function useGalleryOnScreen(shown: boolean): void {
  const byMachine = useGalleryStore((s) => s.byMachine);
  useEffect(() => {
    if (!shown) return;
    useGalleryStore.setState({ onScreen: true });
    reload();
    const timer = setInterval(reload, SHOWN_MS);
    return () => {
      clearInterval(timer);
      useGalleryStore.setState({ onScreen: false });
    };
  }, [shown]);
  useEffect(() => {
    if (shown) useGalleryStore.getState().markSeen();
  }, [shown, byMachine]);
}
