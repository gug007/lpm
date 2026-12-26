import { formatDuration } from "./components/mediaPreview";
import { ANSWER_VIDEO_STEPS, spentLabel, stepLabel } from "./conversation/answerVideo";
import type { MakingVideo } from "./makingVideos";
import { clockLabel } from "./sendLater/time";
import type { SidebarAgentRow } from "./sidebarAgents";
import { doingLabel, leftLabel, progressTag, shownPercent, videoShare } from "./videoProgress";

// How the sidebar says what a video is up to: a mark before a name, a few
// letters at the row's end, and a card on hover.

export const VIDEO_TINT: Record<MakingVideo["stage"], string> = {
  making: "text-[var(--accent-violet-text)]",
  ready: "text-[var(--accent-blue-text)]",
  failed: "text-[var(--accent-red-text)]",
};

const STATE: Record<MakingVideo["stage"], string> = {
  making: "being made",
  ready: "ready",
  failed: "didn’t finish",
};

export const videoState = (video: MakingVideo): string => STATE[video.stage];

const endOf = (video: MakingVideo) => video.now?.endsAt ?? Number.MAX_SAFE_INTEGER;
const ended = (video: MakingVideo) => (video.stage === "making" ? 0 : 1);

/** A row's videos in the order they matter, the first being the one its mark
 *  stands for: those that ended, since they wait on the person, then the one
 *  ready soonest. */
export const byTurn = (videos: MakingVideo[]): MakingVideo[] =>
  [...videos].sort((a, b) => ended(b) - ended(a) || endOf(a) - endOf(b) || videoShare(b) - videoShare(a));

/** Whether an agent's row ends with its video rather than its own mark and
 *  clock: once the agent has nothing newer to say than the video does. */
export const endsWithVideo = ({ pause, state }: Pick<SidebarAgentRow, "pause" | "state">): boolean =>
  pause !== undefined || state === "done" || state === "idle";

function tagOf(video: MakingVideo, now: number): string {
  if (video.stage === "failed") return STATE.failed;
  return video.stage === "ready" ? formatDuration(video.duration ?? 0) : progressTag(video, now);
}

/** What a row ends with for its videos: how the one its mark stands for is, and
 *  how many there are. */
export function videosTag(videos: MakingVideo[], now: number): string {
  const [first] = byTurn(videos);
  if (videos.length === 1) return tagOf(first, now);
  if (first.stage !== "ready") return `${videos.length} · ${tagOf(first, now)}`;
  return `${videos.filter((v) => v.stage === "ready").length} of ${videos.length} ready`;
}

export interface VideoWords {
  /** How long is left or, while nobody knows, what it's doing. */
  time: string;
  note?: string;
  doing?: string;
}

const capital = (text: string) => text.replace(/^./, (c) => c.toUpperCase());
const lower = (text: string) => text.replace(/^./, (c) => c.toLowerCase());

/** What a video's card says, the time first. */
export function videoWords(video: MakingVideo, now: number): VideoWords {
  if (video.stage === "failed") {
    return { time: "Didn’t finish", note: video.error, doing: `Stopped while ${lower(stepLabel(video))}` };
  }
  if (video.stage === "ready") {
    return { time: "Ready", note: ["Click to play", video.duration && formatDuration(video.duration)].filter(Boolean).join(" · ") };
  }
  const { endsAt } = video.now ?? {};
  const percent = shownPercent(video);
  const then = percent ? ` · ${percent}` : "";
  if (endsAt === undefined) {
    const spent = spentLabel(video.startedAt, now);
    return {
      time: doingLabel(video),
      note: /^\d/.test(spent) ? `${spent} so far` : capital(spent),
      doing: `Step ${Math.min(video.step + 1, ANSWER_VIDEO_STEPS.length)} of ${ANSWER_VIDEO_STEPS.length}${then}`,
    };
  }
  return {
    time: capital(leftLabel(endsAt, now, true)),
    note: endsAt > now ? `Ready around ${clockLabel(endsAt)}` : undefined,
    doing: `${doingLabel(video)}${then}`,
  };
}
