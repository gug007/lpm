// How a video being made is going, from what explaincast says of its run
// (src-tauri/src/videomaking). A computer whose explaincast doesn't say sends
// the step alone.

export interface VideoNow {
  label: string;
  /** How far its step is, 100 once that is done. */
  percent?: number;
  /** When the video will be ready, in epoch ms. */
  endsAt?: number;
}

export const ANSWER_VIDEO_STEPS = [
  "Writing the script",
  "Recording the voice",
  "Drawing the scenes",
  "Putting it together",
] as const;

export interface VideoInProgress {
  stage: "making" | "ready" | "failed";
  /** Which of ANSWER_VIDEO_STEPS it's on. */
  step: number;
  /** In epoch ms. */
  startedAt: number;
  /** Absent while its script is written, and from a computer that can't tell. */
  now?: VideoNow;
  /** Why it failed, when it says. */
  error?: string;
}

const MINUTE = 60_000;
const UNKNOWN_SHARE = 0.5;

const optNum = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export function parseVideoNow(raw: unknown): VideoNow | undefined {
  const now = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof now.label !== "string" || !now.label) return undefined;
  return { label: now.label, percent: optNum(now.percent), endsAt: optNum(now.endsAt) };
}

export const stepLabel = (video: VideoInProgress): string =>
  ANSWER_VIDEO_STEPS[Math.min(video.step, ANSWER_VIDEO_STEPS.length - 1)];

/** Which step one that failed got to: "stopped while drawing the scenes". */
export const stoppedLabel = (video: VideoInProgress): string =>
  `stopped while ${stepLabel(video).replace(/^./, (c) => c.toLowerCase())}`;

export const failedLabel = (video: VideoInProgress): string => video.error ?? `It ${stoppedLabel(video)}`;

/** How far the step it's on is, from 0 to 1. */
export function stepShare({ now }: VideoInProgress): number {
  return now?.percent === undefined ? UNKNOWN_SHARE : Math.min(Math.max(now.percent / 100, 0), 1);
}

/** How far the whole video is, from 0 to 1. */
export const videoShare = (video: VideoInProgress): number =>
  (Math.min(video.step, ANSWER_VIDEO_STEPS.length - 1) + stepShare(video)) / ANSWER_VIDEO_STEPS.length;

export const doingLabel = (video: VideoInProgress): string => video.now?.label ?? stepLabel(video);

/** How far its step is, while that says something. */
export const shownPercent = ({ now }: VideoInProgress): string | null =>
  now?.percent !== undefined && now.percent < 100 ? `${Math.round(now.percent)}%` : null;

/** "about 5 min left", or "5 min left" for a narrow place. */
export function leftLabel(endsAt: number, now: number, brief: boolean): string {
  const left = endsAt - now;
  if (left <= 0) return "almost done";
  if (left < MINUTE) return brief ? "under 1 min left" : "under a minute left";
  return `${brief ? "" : "about "}${Math.round(left / MINUTE)} min left`;
}

/** How long it has been at it, in whole minutes. */
export function spentLabel(startedAt: number, now: number): string {
  const minutes = Math.floor((now - startedAt) / MINUTE);
  return minutes < 1 ? "just started" : `${minutes} min`;
}

/** How long until it's ready or, while nobody knows, how long since `since`. */
export function videoClock(video: VideoInProgress, since: number, now: number): string {
  if (video.now?.endsAt !== undefined) return leftLabel(video.now.endsAt, now, true);
  const spent = spentLabel(since, now);
  return now - since < MINUTE ? spent : `${spent} so far`;
}

/** What follows the step under the bars: "62% · about 2 min left", or how long
 *  it has been at it while neither is known. `brief` is for a narrow place. */
export function progressDetail(video: VideoInProgress, now: number, brief = false): string {
  const percent = shownPercent(video);
  const left = video.now?.endsAt === undefined ? null : leftLabel(video.now.endsAt, now, brief);
  return [percent, left].filter(Boolean).join(" · ") || spentLabel(video.startedAt, now);
}

const SHORT_STEPS = ["script", "voice", "scenes", "finishing"] as const;

/** The same in a few letters, at the end of a sidebar line. */
export function progressTag(video: VideoInProgress, now: number): string {
  const { endsAt } = video.now ?? {};
  if (endsAt !== undefined) {
    const left = endsAt - now;
    return left < MINUTE ? "under 1 min" : `${Math.round(left / MINUTE)} min left`;
  }
  const step = Math.min(video.step, SHORT_STEPS.length - 1);
  const percent = shownPercent(video);
  if (!percent) return SHORT_STEPS[step];
  return `${step === 2 ? "trying" : SHORT_STEPS[step]} ${percent}`;
}
