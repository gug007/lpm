import { ANSWER_VIDEO_STEPS } from "../../conversation/answerVideo";
import type { ReplyMedia } from "../../conversation/types";
import type { MakingVideo } from "../../makingVideos";
import type { VideoNow } from "../../videoProgress";
import { emitEvent } from "../ipc";

// The sample chats' videos as the sidebar and the Gallery list them.
const listed = new Map<string, MakingVideo>();

const LABELS: Partial<Record<number, string>> = {
  1: "Recording the voice",
  2: "Trying the steps",
  3: "Rendering the video",
};

/** What a sample video at `step` says it's doing, `share` of the way through
 *  that step. Its script has nothing to measure. */
export function demoNow(step: number, share: number, endsAt: number): VideoNow | undefined {
  const label = LABELS[step];
  if (!label) return undefined;
  return { label, percent: Math.round(share * 100), ...(step === ANSWER_VIDEO_STEPS.length - 1 ? { endsAt } : {}) };
}

type DemoVideo = Pick<MakingVideo, "id" | "stage" | "step" | "startedAt" | "now" | "still"> & {
  title?: string;
  media?: ReplyMedia;
  answer?: boolean;
};

export function listDemoVideo(video: DemoVideo, project: string, terminalId?: string): void {
  const ready = video.stage === "ready";
  listed.set(video.id, {
    id: video.id,
    project,
    title: video.title ?? "A video of an answer",
    stage: video.stage,
    step: video.step,
    startedAt: video.startedAt,
    now: video.now,
    still: video.still,
    terminalId,
    answer: video.answer ?? true,
    ...(ready ? { endedAt: Date.now(), path: video.media?.path, duration: video.media?.duration } : {}),
  });
  emitEvent("videos-making-changed", null);
}

export function unlistDemoVideo(id: string): void {
  if (listed.delete(id)) emitEvent("videos-making-changed", null);
}

export const listDemoVideos = (): MakingVideo[] => structuredClone([...listed.values()]);
