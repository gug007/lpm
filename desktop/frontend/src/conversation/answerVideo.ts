import type { VideoInProgress } from "../videoProgress";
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

export interface AnswerVideo extends VideoInProgress {
  id: string;
  /** The answer's entry. */
  item: string;
  depth: AnswerVideoDepth;
  /** Absent from a computer that can't be asked for one. */
  quality?: VideoQuality;
  title?: string;
  /** A picture of it so far, until it's ready. */
  still?: string;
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

/** The question a moment of the video starts in the composer. It carries the
 *  words said there, since the agent in the chat hasn't seen the video. */
export function askAboutMoment(video: AnswerVideo, at: number, time: string): string {
  const said = video.lines?.findLast((line) => line.at <= at)?.text;
  return said ? `At ${time} in the video (“${said}”): ` : `At ${time} in the video: `;
}
