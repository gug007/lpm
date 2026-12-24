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
  stage: "making" | "ready" | "failed";
  /** Which of ANSWER_VIDEO_STEPS it's on. */
  step: number;
  /** In epoch ms. */
  startedAt: number;
  title?: string;
  error?: string;
  media?: ReplyMedia;
  /** What it says. */
  lines?: AnswerVideoLine[];
}

export const ANSWER_VIDEO_DEPTHS: readonly { id: AnswerVideoDepth; name: string; length: string }[] = [
  { id: "idea", name: "Main idea", length: "1 min" },
  { id: "steps", name: "Step by step", length: "2–3 min" },
  { id: "code", name: "Through the code", length: "2–3 min" },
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

const stepOf = (video: AnswerVideo) => ANSWER_VIDEO_STEPS[Math.min(video.step, ANSWER_VIDEO_STEPS.length - 1)];

export const stepLabel = (video: AnswerVideo): string => stepOf(video);

export const answerVideoTitle = (video: AnswerVideo): string => video.title ?? "A video of this answer";

/** How long it has been at it, in whole minutes. */
export function spentLabel(startedAt: number, now: number): string {
  const minutes = Math.floor((now - startedAt) / 60_000);
  return minutes < 1 ? "just started" : `${minutes} min`;
}

export function failedLabel(video: AnswerVideo): string {
  return video.error ?? `It stopped while ${stepOf(video).replace(/^./, (c) => c.toLowerCase())}`;
}

/** The question a moment of the video starts in the composer. It carries the
 *  words said there, since the agent in the chat hasn't seen the video. */
export function askAboutMoment(video: AnswerVideo, at: number, time: string): string {
  const said = video.lines?.findLast((line) => line.at <= at)?.text;
  return said ? `At ${time} in the video (“${said}”): ` : `At ${time} in the video: `;
}
