import { isVideoQuality, type VideoQuality } from "./videoQuality";

export const VIDEO_SKILL = "explaincast";

const ALREADY_A_CALL = new RegExp(`^\\s*[/$]${VIDEO_SKILL}(\\s|$)`);
const QUALITY_ASKED = /(^|\s)--quality[ =](\w+)(?=\s|$)/;

// The prompt as the agent receives it. Claude Code runs a skill as "/name";
// every other agent takes the "$name" skill mention, the way lpm's own skills
// are sent. A prompt that already calls the skill goes through untouched, so a
// re-sent or restored one is never wrapped twice. Normal quality goes unsaid,
// and one written in the prompt wins.
export function buildVideoRequest(cli: string | null, prompt: string, quality: VideoQuality = "normal"): string {
  if (ALREADY_A_CALL.test(prompt)) return prompt;
  const asked = quality === "normal" || /(^|\s)--quality\b/.test(prompt) ? "" : ` --quality ${quality}`;
  return `${cli === "claude" ? "/" : "$"}${VIDEO_SKILL} ${prompt.trim()}${asked}`;
}

export interface VideoRequest {
  /** What the video is about, as it was typed. */
  about: string;
  /** Absent when the prompt named none. */
  quality?: VideoQuality;
}

/** The request `buildVideoRequest` made, or the person typed, read back into
 *  what it's about; null for a prompt that asks for no video. */
export function readVideoRequest(prompt: string): VideoRequest | null {
  const call = ALREADY_A_CALL.exec(prompt);
  if (!call) return null;
  const said = prompt.slice(call[0].length);
  const asked = QUALITY_ASKED.exec(said);
  if (!asked || !isVideoQuality(asked[2])) return { about: said.trim() };
  const about = `${said.slice(0, asked.index)}${said.slice(asked.index + asked[0].length)}`;
  return { about: about.trim(), quality: asked[2] };
}
