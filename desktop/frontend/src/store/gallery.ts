import { create } from "zustand";
import { FocusMainWindow, GalleryMedia } from "../../bridge/commands";
import { parseGalleryItems, type GalleryItem } from "../gallery/galleryModel";
import { IS_MIRROR_WINDOW } from "../mirror";
import { prefixName } from "../peer/markers";
import type { ConnectedPeer } from "../peer/route";
import { useAppStore } from "./app";

const SEEN_KEY = "lpm.gallery.seenAt";

const nowSecs = () => Math.floor(Date.now() / 1000);

// The first time, everything already made counts as seen.
function readSeen(): number {
  try {
    const saved = Number(localStorage.getItem(SEEN_KEY));
    if (Number.isFinite(saved) && saved > 0) return saved;
    localStorage.setItem(SEEN_KEY, String(nowSecs()));
  } catch {
    /* no storage: nothing is new */
  }
  return nowSecs();
}

interface GalleryState {
  // What each computer's agents made, by machine slug ("" for this one).
  byMachine: Record<string, GalleryItem[]>;
  peers: ConnectedPeer[];
  loaded: boolean;
  // When the Gallery was last on screen, in unix seconds: what's newer is new.
  seenAt: number;
  // The item the viewer shows, by path; null while it's closed.
  viewing: string | null;
  // A Gallery page is on screen, so what arrives needs no toast.
  onScreen: boolean;
  load: () => Promise<void>;
  markSeen: () => void;
  view: (path: string | null) => void;
}

let loadSeq = 0;

export const useGalleryStore = create<GalleryState>((set, get) => ({
  byMachine: {},
  peers: [],
  loaded: false,
  seenAt: readSeen(),
  viewing: null,
  onScreen: false,

  load: async () => {
    const seq = ++loadSeq;
    const machines = ["", ...get().peers.map((p) => p.slug)];
    // A paired computer whose lpm has no Gallery keeps what it had, which is nothing.
    const lists = await Promise.all(
      machines.map((m) =>
        GalleryMedia(m ? prefixName(m, "") : "").then(parseGalleryItems, () => null),
      ),
    );
    if (seq !== loadSeq) return;
    set((s) => {
      const next: Record<string, GalleryItem[]> = {};
      machines.forEach((m, i) => {
        const list = lists[i] ?? s.byMachine[m];
        if (list) next[m] = list;
      });
      return { byMachine: next, loaded: true };
    });
  },

  markSeen: () => {
    const seenAt = nowSecs();
    try {
      localStorage.setItem(SEEN_KEY, String(seenAt));
    } catch {
      /* kept for this session only */
    }
    set({ seenAt });
  },

  view: (viewing) => set({ viewing }),
}));

export function useNewGalleryCount(): number {
  return useGalleryStore((s) => {
    let n = 0;
    for (const list of Object.values(s.byMachine)) for (const item of list) if (item.at > s.seenAt) n++;
    return n;
  });
}

// The Gallery of every project, open on `path` when one is given. A detached
// window has no main area of its own, so the main window shows it.
export function openGalleryView(path: string | null = null): void {
  if (IS_MIRROR_WINDOW) {
    void FocusMainWindow(undefined, "gallery");
    return;
  }
  useGalleryStore.getState().view(path);
  useAppStore.getState().setView("gallery");
}

export function openProjectGallery(project: string, path: string | null = null): void {
  useGalleryStore.getState().view(path);
  useAppStore.getState().openProjectDetailView(project, "gallery");
}
