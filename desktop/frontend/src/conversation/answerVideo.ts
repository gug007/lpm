import type { VideoNow } from "../videoProgress";
import type { VideoQuality } from "../videoQuality";
import type { VideoMinutes } from "../videoVoice";
import type { ReplyMedia } from "./types";

// A video explaining one answer, made in the background by the computer the
// chat runs on (src-tauri/src/answervideo), which keeps the list and sends it
// with the conversation.

export type AnswerVideoDepth = "idea" | "steps" | "code";

export interface AnswerVideoLine {
  /** Seconds in. */
  at: number;
  text: string;
}

export interface AnswerVideo {
  id: string;
  /** The answer's entry. */
  item: string;
  depth: AnswerVideoDepth;
  /** Absent from a computer that can't be asked for one. */
  quality?: VideoQuality;
  stage: "making" | "ready" | "failed";
  /** Which of ANSWER_VIDEO_STEPS it's on. */
  step: number;
  /** In epoch ms. */
  startedAt: number;
  /** Absent while its script is written, and from a computer that can't tell. */
  now?: VideoNow;
  title?: string;
  /** A picture of it so far, until it's ready. */
  still?: string;
  error?: string;
  /** A newer one that was to take a finished one's place and didn't finish,
   *  until it's dismissed. */
  unfinished?: { id: string; why: string };
  media?: ReplyMedia;
  /** What it says. */
  lines?: AnswerVideoLine[];
}

export const ANSWER_VIDEO_DEPTHS: readonly {
  id: AnswerVideoDepth;
  name: string;
  length: string;
  /** The same length as numbers, to price it by. */
  minutes: VideoMinutes;
}[] = [
  { id: "idea", name: "Main idea", length: "1 min", minutes: [1, 1] },
  { id: "steps", name: "Step by step", length: "2–3 min", minutes: [2, 3] },
  { id: "code", name: "Through the code", length: "2–3 min", minutes: [2, 3] },
];

export const DEFAULT_ANSWER_VIDEO_DEPTH: AnswerVideoDepth = "idea";

export const isAnswerVideoDepth = (value: unknown): value is AnswerVideoDepth =>
  ANSWER_VIDEO_DEPTHS.some((depth) => depth.id === value);

export const ANSWER_VIDEO_STEPS = [
  "Writing the script",
  "Recording the voice",
  "Drawing the scenes",
  "Putting it together",
] as const;

export const stepLabel = (video: Pick<AnswerVideo, "step">): string =>
  ANSWER_VIDEO_STEPS[Math.min(video.step, ANSWER_VIDEO_STEPS.length - 1)];

/** What a frame says of a chat's videos, with those that are as they `were` kept
 *  as they are: a video being made says something new every few seconds, and
 *  only its own answer needs drawing again. */
export function keepUnchanged<T extends { id: string }>(were: T[] | undefined, videos: T[]): T[] {
  return videos.map((video) => {
    const was = were?.find((v) => v.id === video.id);
    return was && JSON.stringify(was) === JSON.stringify(video) ? was : video;
  });
}

export const answerVideoTitle = (video: AnswerVideo): string => video.title ?? "A video of this answer";

/** How long it has been at it, in whole minutes. */
export function spentLabel(startedAt: number, now: number): string {
  const minutes = Math.floor((now - startedAt) / 60_000);
  return minutes < 1 ? "just started" : `${minutes} min`;
}

export function failedLabel(video: Pick<AnswerVideo, "step" | "error">): string {
  return video.error ?? `It stopped while ${stepLabel(video).replace(/^./, (c) => c.toLowerCase())}`;
}

/** The question a moment of the video starts in the composer. It carries the
 *  words said there, since the agent in the chat hasn't seen the video. */
export function askAboutMoment(video: AnswerVideo, at: number, time: string): string {
  const said = video.lines?.findLast((line) => line.at <= at)?.text;
  return said ? `At ${time} in the video (“${said}”): ` : `At ${time} in the video: `;
}
