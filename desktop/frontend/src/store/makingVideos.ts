import { useMemo } from "react";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { VideosMaking } from "../../bridge/commands";
import { readLocalJson, writeLocalJson } from "../localJson";
import { isUnopened, parseMakingVideos, type MakingVideo } from "../makingVideos";
import { prefixName } from "../peer/markers";
import { useGalleryStore } from "./gallery";

const OPENED_KEY = "lpm.videos.opened";
const KEEP_OPENED = 200;

const readOpened = () =>
  new Set(readLocalJson(OPENED_KEY, (v) => (Array.isArray(v) ? v.filter((id) => typeof id === "string") : undefined), []));

// What each computer last answered, by machine slug ("" for this one), with the
// answer as it came: one that says nothing new changes nothing.
type ByMachine = Record<string, { read: string; videos: MakingVideo[] }>;

interface MakingVideosState {
  byMachine: ByMachine;
  // Every computer's, this one's first.
  videos: MakingVideo[];
  // The ended ones the person opened.
  opened: ReadonlySet<string>;
  // Asks every computer, or `machine` alone.
  load: (machine?: string) => Promise<void>;
  open: (ids: string[]) => void;
  // The same for whichever is the file at `path`, wherever it played.
  openFile: (path: string) => void;
}

const machines = () => ["", ...useGalleryStore.getState().peers.map((p) => p.slug)];

const listed = (byMachine: ByMachine) => ({ byMachine, videos: machines().flatMap((m) => byMachine[m]?.videos ?? []) });

// Each computer's latest ask, so a slow one holds up no other and a late answer
// takes the place of none after it.
const asked = new Map<string, number>();

export const useMakingVideosStore = create<MakingVideosState>((set, get) => ({
  byMachine: {},
  videos: [],
  opened: readOpened(),

  load: async (machine) => {
    const known = machines();
    const had = Object.entries(get().byMachine);
    const still = had.filter(([m]) => known.includes(m));
    if (still.length < had.length) set(listed(Object.fromEntries(still)));
    await Promise.all(
      (machine === undefined ? known : [machine]).map(async (m) => {
        const ask = (asked.get(m) ?? 0) + 1;
        asked.set(m, ask);
        // A paired computer whose lpm doesn't follow videos has none to show, and
        // one that didn't answer isn't asked what it had.
        const answer = await VideosMaking(m ? prefixName(m, "") : "").catch(() => []);
        if (asked.get(m) !== ask || !machines().includes(m)) return;
        const read = JSON.stringify(answer);
        const { byMachine } = get();
        if (byMachine[m]?.read !== read) set(listed({ ...byMachine, [m]: { read, videos: parseMakingVideos(answer) } }));
      }),
    );
  },

  open: (ids) => {
    const { opened } = get();
    if (ids.every((id) => opened.has(id))) return;
    const next = [...opened, ...ids.filter((id) => !opened.has(id))].slice(-KEEP_OPENED);
    writeLocalJson(OPENED_KEY, next);
    set({ opened: new Set(next) });
  },

  openFile: (path) => get().open(get().videos.filter((v) => v.path === path).map((v) => v.id)),
}));

const NONE: MakingVideo[] = [];

// The videos the sidebar still has something to say about, as `pick` tells them
// apart: only the rows it picks any for are drawn again as a video moves on.
function useSidebarVideos<T>(pick: (video: MakingVideo) => T | undefined): T[] {
  const seenAt = useGalleryStore((s) => s.seenAt);
  return useMakingVideosStore(
    useShallow((s) =>
      s.videos.flatMap((v) => {
        const picked = v.stage === "making" || isUnopened(v, s.opened, seenAt) ? pick(v) : undefined;
        return picked === undefined ? [] : [picked];
      }),
    ),
  );
}

export const useProjectVideos = (project: string): MakingVideo[] =>
  useSidebarVideos((v) => (v.project === project ? v : undefined));

/** The videos made from a tab, or of an answer in it. */
export const useTabVideos = (terminalId: string | null): MakingVideo[] =>
  useSidebarVideos((v) => (v.terminalId === terminalId ? v : undefined));

/** The tabs `useTabVideos` has something for. */
export const useVideoTabs = (): string[] => useSidebarVideos((v) => v.terminalId);

export const useMakingVideos = (): MakingVideo[] => {
  const videos = useMakingVideosStore((s) => s.videos);
  return useMemo(() => {
    const making = videos.filter((v) => v.stage === "making");
    return making.length > 0 ? making : NONE;
  }, [videos]);
};

export const useMakingCount = (): number =>
  useMakingVideosStore((s) => s.videos.reduce((n, v) => n + (v.stage === "making" ? 1 : 0), 0));
