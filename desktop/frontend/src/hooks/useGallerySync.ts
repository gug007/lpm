import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { announceFresh } from "../gallery/galleryNews";
import { freshItems } from "../gallery/galleryModel";
import { watchConnectedPeers } from "../peer/route";
import { nowSecs, peerSlugs, useGalleryStore } from "../store/gallery";
import { useMakingVideosStore } from "../store/makingVideos";

// lpm says when it generated something; explaincast writes its videos outside
// lpm, so the list is also read again on a clock: each tick while a Gallery
// is on screen, now and then otherwise.
const TICK_MS = 10_000;
const HIDDEN_MS = 60_000;
// A read this recent stands for one a focus or a page asks for.
const RECENT_MS = 5_000;

function reloadOlderThan(ms: number): void {
  const s = useGalleryStore.getState();
  if (!document.hidden && Date.now() - s.loadedAt >= ms) void s.load();
}

// Whether an answer's video, which has a toast of its own.
const isAnswers = (path: string) => useMakingVideosStore.getState().videos.some((v) => v.answer && v.path === path);

/** Keeps what agents made on this computer and every connected paired one
 *  current, for the Gallery pages and the footer's Gallery row, and toasts
 *  what an agent just made. */
export function useGallerySync(): void {
  useEffect(() => {
    const store = useGalleryStore;
    void store.getState().load();
    const offPeers = watchConnectedPeers((peers) => {
      const changed = peerSlugs(peers) !== peerSlugs(store.getState().peers);
      store.setState({ peers });
      if (changed) void store.getState().load();
    });
    const offChanged = EventsOn("gallery-changed", () => void store.getState().load());
    const onFocus = () => reloadOlderThan(RECENT_MS);
    window.addEventListener("focus", onFocus);
    const timer = setInterval(() => reloadOlderThan(store.getState().onScreen > 0 ? 0 : HIDDEN_MS), TICK_MS);

    let known: Set<string> | null = null;
    const offNews = store.subscribe((s, prev) => {
      if (s.items === prev.items) return;
      const fresh = known ? freshItems(known, s.items, nowSecs()).filter((i) => !isAnswers(i.path)) : [];
      known = new Set(s.items.map((i) => i.path));
      if (fresh.length > 0 && s.onScreen === 0) announceFresh(fresh);
    });
    return () => {
      offNews();
      offPeers();
      offChanged();
      window.removeEventListener("focus", onFocus);
      clearInterval(timer);
    };
  }, []);
}

/** While a Gallery page is on screen: it's counted, read now, and what it
 *  shows is seen. */
export function useGalleryOnScreen(shown: boolean): void {
  const items = useGalleryStore((s) => s.items);
  useEffect(() => {
    if (!shown) return;
    useGalleryStore.setState((s) => ({ onScreen: s.onScreen + 1 }));
    reloadOlderThan(RECENT_MS);
    return () => useGalleryStore.setState((s) => ({ onScreen: s.onScreen - 1 }));
  }, [shown]);
  useEffect(() => {
    if (shown) useGalleryStore.getState().markSeen();
  }, [shown, items]);
}
