import { useState, type ReactNode } from "react";
import { Play, Video } from "lucide-react";
import { DEFAULT_ANSWER_VIDEO_DEPTH, type AnswerVideoDepth } from "../../../conversation/answerVideo";
import { closeAnswerVideo, openAnswerVideo, useAnswerVideoStore } from "../../../store/answerVideo";
import { useUsualVideoQuality } from "../../../hooks/useVideoQuality";
import { saveSettings, useSettingsStore } from "../../../store/settings";
import { doingLabel, videoShare } from "../../../videoProgress";
import type { VideoQuality } from "../../../videoQuality";
import type { EntryAction } from "../ConversationEntryActions";
import type { ConversationMenuItem } from "../ConversationMenu";
import { useConversationScope, useConversationState } from "../conversationScope";
import { AnswerVideoCard } from "./AnswerVideoCard";
import { AnswerVideoStrip } from "./AnswerVideoStrip";

const LABEL = "Explain in a video";

export interface AnswerVideoOffer {
  /** Its button in the answer's row; absent where the chat has no videos. */
  action?: EntryAction;
  /** The same in a menu, while there's something to do. */
  item?: ConversationMenuItem;
  /** The video under the answer: on its way, ready or stopped. */
  strip: ReactNode;
}

// "Explain in a video" for one answer: starting it as deep as the last one,
// how far it is, and the video itself.
export function useAnswerVideo(id: string | undefined, reply: boolean | undefined): AnswerVideoOffer {
  const { video: actions } = useConversationScope();
  const video = useConversationState((state) => (id && reply ? state.videos?.get(id) : undefined));
  const off = useConversationState((state) => state.videosOff);
  const open = useAnswerVideoStore((s) => video !== undefined && s.open === video.id);
  const depth = useSettingsStore((s) => s.videoDepth) ?? DEFAULT_ANSWER_VIDEO_DEPTH;
  const usual = useUsualVideoQuality();
  // Picked on the card, for the one video it starts.
  const [picked, setPicked] = useState<VideoQuality | null>(null);
  if (!actions || !id || !reply) return { strip: null };

  const quality = picked ?? usual;
  const start = (as: AnswerVideoDepth) => {
    if (as !== depth) void saveSettings({ videoDepth: as === DEFAULT_ANSWER_VIDEO_DEPTH ? undefined : as });
    actions.start(id, as, quality);
  };
  const toggle = () => video && (open ? closeAnswerVideo(video.id) : openAnswerVideo(video.id));
  const strip = video ? <AnswerVideoStrip video={video} open={open} onAgain={() => actions.start(id, video.depth, video.quality)} /> : null;

  if (video?.stage === "making") {
    return {
      strip,
      action: {
        label: `Making a video · ${doingLabel(video)}`,
        icon: Video,
        progress: videoShare(video),
        tint: "violet",
        onClick: () => {},
      },
    };
  }
  if (video?.stage === "ready") {
    return {
      strip,
      action: { label: "Watch the video", icon: Play, tint: "violet", onClick: toggle },
      item: { label: "Watch the video", onClick: () => openAnswerVideo(video.id) },
    };
  }
  if (off) return { strip, action: { label: LABEL, icon: Video, off, onClick: () => {} } };
  return {
    strip,
    action: {
      label: LABEL,
      icon: Video,
      onClick: () => start(depth),
      card: <AnswerVideoCard depth={depth} quality={quality} onQuality={setPicked} onStart={start} />,
      cardCloses: true,
    },
    item: { label: LABEL, onClick: () => start(depth) },
  };
}
