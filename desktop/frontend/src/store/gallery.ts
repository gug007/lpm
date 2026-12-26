import { create } from "zustand";
import { FocusMainWindow, GalleryMedia } from "../../bridge/commands";
import { newestFirst, parseGalleryItems, type GalleryItem } from "../gallery/galleryModel";
import { readLocalJson, writeLocalJson } from "../localJson";
import { IS_MIRROR_WINDOW } from "../mirror";
import { prefixName } from "../peer/markers";
import type { ConnectedPeer } from "../peer/route";
import { useAppStore } from "./app";

const SEEN_KEY = "lpm.gallery.seenAt";

export const nowSecs = () => Math.floor(Date.now() / 1000);

// The first time, everything already made counts as seen.
function readSeen(): number {
  const saved = readLocalJson(SEEN_KEY, (v) => (typeof v === "number" && v > 0 ? v : undefined), 0);
  if (saved > 0) return saved;
  writeLocalJson(SEEN_KEY, nowSecs());
  return nowSecs();
}

interface GalleryState {
  // What each computer's agents made, by machine slug ("" for this one).
  byMachine: Record<string, GalleryItem[]>;
  // All of it, newest first, but for what's on its way to the Trash.
  items: GalleryItem[];
  // Files moved to the Trash whose Undo still shows, or that were just moved.
  trashing: ReadonlySet<string>;
  peers: ConnectedPeer[];
  loaded: boolean;
  // When the list was last read, in ms.
  loadedAt: number;
  // When the Gallery was last on screen, in unix seconds: what's newer is new.
  seenAt: number;
  // How many Gallery pages are on screen; while any is, what arrives needs no toast.
  onScreen: number;
  // A file asked to open in the Gallery of every project, until that page takes it.
  request: string | null;
  load: () => Promise<void>;
  markSeen: () => void;
  setTrashing: (paths: string[], on: boolean) => void;
}

export const peerSlugs = (peers: ConnectedPeer[]) => peers.map((p) => p.slug).join("\n");

let loadSeq = 0;
// Each computer's last answer as it came, so a read that finds nothing new
// keeps the lists everything is drawn from.
const lastRead = new Map<string, string>();

const listed = (byMachine: Record<string, GalleryItem[]>, trashing: ReadonlySet<string>) =>
  newestFirst(Object.values(byMachine).flat().filter((item) => !trashing.has(item.path)));

export const useGalleryStore = create<GalleryState>((set, get) => ({
  byMachine: {},
  items: [],
  trashing: new Set(),
  peers: [],
  loaded: false,
  loadedAt: 0,
  seenAt: readSeen(),
  onScreen: 0,
  request: null,

  load: async () => {
    const seq = ++loadSeq;
    const machines = ["", ...get().peers.map((p) => p.slug)];
    // A paired computer whose lpm has no Gallery keeps what it had, which is nothing.
    const answers = await Promise.all(
      machines.map((m) => GalleryMedia(m ? prefixName(m, "") : "").catch(() => null)),
    );
    if (seq !== loadSeq) return;
    const prev = get().byMachine;
    const next: Record<string, GalleryItem[]> = {};
    machines.forEach((m, i) => {
      const answer = answers[i];
      if (answer === null) {
        if (prev[m]) next[m] = prev[m];
        return;
      }
      const raw = JSON.stringify(answer);
      next[m] = raw === lastRead.get(m) && prev[m] ? prev[m] : parseGalleryItems(answer);
      lastRead.set(m, raw);
    });
    const keys = Object.keys(next);
    const same = keys.length === Object.keys(prev).length && keys.every((m) => next[m] === prev[m]);
    set({
      ...(same && get().loaded ? {} : { byMachine: next, items: listed(next, get().trashing) }),
      loaded: true,
      loadedAt: Date.now(),
    });
  },

  markSeen: () => {
    const seenAt = nowSecs();
    writeLocalJson(SEEN_KEY, seenAt);
    set({ seenAt });
  },

  setTrashing: (paths, on) =>
    set((s) => {
      const trashing = new Set(s.trashing);
      for (const path of paths) {
        if (on) trashing.add(path);
        else trashing.delete(path);
      }
      return { trashing, items: listed(s.byMachine, trashing) };
    }),
}));

export function useNewGalleryCount(): number {
  return useGalleryStore((s) => s.items.filter((item) => item.at > s.seenAt).length);
}

// The Gallery of every project, open on `path` when one is given. A detached
// window has no main area of its own, so the main window shows it.
export function openGalleryView(path: string | null = null): void {
  if (IS_MIRROR_WINDOW) {
    void FocusMainWindow(undefined, "gallery");
    return;
  }
  useGalleryStore.setState({ request: path });
  useAppStore.getState().setView("gallery");
}
