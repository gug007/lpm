import { parseVideoNow, type VideoInProgress } from "./videoProgress";

/** A video being made on this computer or a connected one, or one that ended
 *  in the last day (src-tauri/src/videomaking). */
export interface MakingVideo extends VideoInProgress {
  id: string;
  project: string;
  title: string;
  stage: "making" | "ready" | "failed";
  /** In epoch ms. */
  endedAt?: number;
  /** A picture of it so far. */
  still?: string;
  /** The finished file, once it's ready, and how long that is in seconds. */
  path?: string;
  duration?: number;
  error?: string;
  /** The tab its agent, or the answer it explains, is in. */
  terminalId?: string;
  /** Whether it explains an answer, whose chat shows it. */
  answer: boolean;
}

const STAGES: readonly unknown[] = ["making", "ready", "failed"];
const MOST_LINES = 3;

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function parseMakingVideos(raw: unknown): MakingVideo[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r): MakingVideo[] => {
    const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    const id = str(o.id);
    const project = str(o.project);
    if (!id || !project || !STAGES.includes(o.stage)) return [];
    return [
      {
        id,
        project,
        title: str(o.title),
        stage: o.stage as MakingVideo["stage"],
        step: num(o.step),
        startedAt: num(o.startedAt),
        endedAt: num(o.endedAt) || undefined,
        now: parseVideoNow(o.now),
        still: str(o.still) || undefined,
        path: str(o.path) || undefined,
        duration: num(o.duration) || undefined,
        error: str(o.error) || undefined,
        terminalId: str(o.terminalId) || undefined,
        answer: o.answer === true,
      },
    ];
  });
}

/** Whether an ended video still waits to be opened. A Gallery on screen since
 *  has shown a finished one. */
export function isUnopened(video: MakingVideo, opened: ReadonlySet<string>, gallerySeenAt: number): boolean {
  if (video.stage === "making" || opened.has(video.id)) return false;
  return video.stage === "failed" || (video.endedAt ?? 0) > gallerySeenAt * 1000;
}

/** What a project's row lists: the ones that ended first, since they wait on
 *  the person, then those being made, oldest first. */
export function sidebarVideos(videos: MakingVideo[]): { shown: MakingVideo[]; rest: MakingVideo[] } {
  const ended = videos.filter((v) => v.stage !== "making");
  const making = videos.filter((v) => v.stage === "making");
  const all = [...ended, ...making];
  return { shown: all.slice(0, MOST_LINES), rest: all.slice(MOST_LINES) };
}

/** The videos that ended between `prev` and `next`. */
export function newlyEnded(prev: MakingVideo[], next: MakingVideo[]): MakingVideo[] {
  const making = new Set(prev.filter((v) => v.stage === "making").map((v) => v.id));
  return next.filter((v) => v.stage !== "making" && making.has(v.id));
}
