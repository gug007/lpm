import { buildImageRequest } from "./imageRequest";
import { VIDEO_QUALITY_INFO, type VideoQuality } from "./videoQuality";
import { buildVideoRequest } from "./videoRequest";

// What the next prompt asks the agent to answer with, instead of text.
export type AnswerKind = "video" | "image";

// What a prompt asks the agent for while each kind is on.
export const ANSWER_KINDS: Record<AnswerKind, { askedFor: string }> = {
  video: { askedFor: "a video" },
  image: { askedFor: "an image" },
};

/** What Send says for a video, with its quality when it isn't the normal one. */
export const videoSendLabel = (label: string, quality: VideoQuality = "normal"): string =>
  quality === "normal" ? label : `${label} · ${VIDEO_QUALITY_INFO[quality].name}`;

export function answerSendLabel(kind: AnswerKind, quality?: VideoQuality): string {
  const label = `Send for ${ANSWER_KINDS[kind].askedFor}`;
  return kind === "video" ? videoSendLabel(label, quality) : label;
}

/** The prompt as the agent receives it while the next prompt asks for `kind`. */
export function buildAnswerRequest(
  kind: AnswerKind,
  cli: string | null,
  prompt: string,
  quality?: VideoQuality,
): string {
  return kind === "video" ? buildVideoRequest(cli, prompt, quality) : buildImageRequest(prompt);
}
