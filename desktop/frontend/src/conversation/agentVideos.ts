import { VIDEO_QUALITY_INFO, type VideoQuality } from "../videoQuality";
import { leftLabel, type VideoInProgress } from "../videoProgress";
import { spentLabel } from "./answerVideo";
import type { ConversationRow } from "./rows";
import type { ConversationItem, ReplyMedia } from "./types";

/** A video the chat's own agent makes, asked for in it, which the computer
 *  running the chat sends with the conversation (src-tauri/src/videomaking/chat.rs). */
export interface AgentVideo extends VideoInProgress {
  id: string;
  title: string;
  stage: "making" | "ready" | "failed";
  /** When its newest run began, in epoch ms: what it's for was asked before that. */
  runAt: number;
  /** Absent when it names none. */
  quality?: VideoQuality;
  /** A picture of it so far. */
  still?: string;
  error?: string;
  media?: ReplyMedia;
}

const qualityLabel = ({ quality }: AgentVideo) =>
  quality && quality !== "normal" ? `${VIDEO_QUALITY_INFO[quality].name} quality` : null;

/** What a video is called under it. Of `several`, often the same one at two
 *  qualities, each says its own first. */
export function videoCaption(video: AgentVideo, several: boolean): string {
  const quality = several && qualityLabel(video);
  return quality ? `${quality} · ${video.title}` : video.title;
}

function named(video: AgentVideo, several: boolean): string {
  if (!several) return "the video";
  const quality = qualityLabel(video);
  return `the video “${video.title}”${quality ? ` (${quality.toLowerCase()})` : ""}`;
}

/** What the chat asks its agent for a video to be stopped, or made after all. */
export const stopAsk = (video: AgentVideo, several: boolean): string => `Stop making ${named(video, several)}.`;
export const againAsk = (video: AgentVideo, several: boolean): string =>
  several
    ? `Try making ${named(video, several)} again. It didn’t finish.`
    : "The video didn’t finish. Try making it again.";

/** What says where the videos go, which changes far less than how far they are. */
export const videoPlacesKey = (videos: AgentVideo[] = []): string =>
  JSON.stringify(videos.map((v) => [v.id, v.stage, v.runAt, v.media?.path]));

/** How long until it's ready or, while nobody knows, since it was asked for. */
export function videoClock(video: VideoInProgress, since: number, now: number): string {
  if (video.now?.endsAt !== undefined) return leftLabel(video.now.endsAt, now, true);
  const spent = spentLabel(since, now);
  return now - since < 60_000 ? spent : `${spent} so far`;
}

const names = (item: ConversationItem, path: string) =>
  item.kind === "text" && !!item.media?.some((media) => media.path === path);

const BETWEEN_TURNS: ReadonlySet<ConversationRow["kind"]> = new Set(["day", "gap", "fork"]);

/**
 * `rows` with the videos the agent makes, each at the end of what came of the
 * prompt its newest run is for: the agent often goes on in turns of its own while
 * one renders, and the video stays under all of them until a reply shows the
 * finished file. One that came to nothing goes once the person has gone on.
 */
export function withAgentVideos(
  rows: ConversationRow[],
  items: ConversationItem[],
  videos: AgentVideo[] = [],
): ConversationRow[] {
  const under = new Map<string, { ids: string[]; since: number; next?: string }>();
  for (const { id, stage, runAt, media } of videos) {
    const from = items.findLastIndex((item) => item.kind === "prompt" && item.at !== undefined && item.at <= runAt);
    const asked = items[from];
    if (asked?.at === undefined) continue;
    const to = items.findIndex((item, i) => i > from && item.kind === "prompt");
    if (stage === "failed" && to !== -1) continue;
    const came = items.slice(from, to === -1 ? undefined : to);
    if (stage === "ready" && media && came.some((item) => names(item, media.path))) continue;
    const place = under.get(asked.id);
    if (place) place.ids.push(id);
    else under.set(asked.id, { ids: [id], since: asked.at, next: items[to]?.id });
  }
  if (under.size === 0) return rows;
  const out = [...rows];
  for (const [prompt, { next, ...videos }] of under) {
    let at = next === undefined ? -1 : out.findIndex((row) => row.id === next);
    if (at === -1) at = out.length;
    while (at > 0 && BETWEEN_TURNS.has(out[at - 1].kind)) at--;
    out.splice(at, 0, { kind: "videos", id: `videos:${prompt}`, ...videos });
  }
  return out;
}
