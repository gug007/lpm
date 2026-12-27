import { useCallback, useState, type ReactNode } from "react";
import { Video } from "lucide-react";
import { DEFAULT_ANSWER_VIDEO_DEPTH } from "../../../conversation/answerVideo";
import { useUsualVideoQuality } from "../../../hooks/useVideoQuality";
import { saveSettings, useSettingsStore } from "../../../store/settings";
import { doingLabel, videoShare } from "../../../videoProgress";
import type { EntryAction } from "../ConversationEntryActions";
import type { ConversationMenuItem } from "../ConversationMenu";
import { useConversationScope, useConversationState } from "../conversationScope";
import { AnswerVideoCard, type AnswerVideoPick } from "./AnswerVideoCard";
import { AnswerVideoFigure } from "./AnswerVideoFigure";

const LABEL = "Explain in a video";
const ACTION = "video";

export interface AnswerVideoOffer {
  /** Its button in the answer's row; absent where the chat has no videos, and
   *  once there's one under the answer to play. */
  action?: EntryAction;
  /** The same in a menu, while there's something to do. */
  item?: ConversationMenuItem;
  /** The video under the answer: on its way, ready or stopped. */
  figure: ReactNode;
}

// "Explain in a video" for one answer: starting it as deep as the last one,
// how far it is, and the video itself.
export function useAnswerVideo(id: string | undefined, reply: boolean | undefined): AnswerVideoOffer {
  const { video: actions } = useConversationScope();
  const video = useConversationState((state) => (id && reply ? state.videos?.get(id) : undefined));
  const off = useConversationState((state) => state.videosOff);
  const last = useSettingsStore((s) => s.videoDepth) ?? DEFAULT_ANSWER_VIDEO_DEPTH;
  const usual = useUsualVideoQuality();
  // Picked on the card, for the one video it starts.
  const [picked, setPicked] = useState<AnswerVideoPick | null>(null);
  const pick = useCallback((more: AnswerVideoPick | null) => setPicked((now) => more && { ...now, ...more }), []);
  if (!actions || !id || !reply) return { figure: null };

  const { depth = last, quality = usual } = picked ?? {};
  const start = () => {
    if (depth !== last) void saveSettings({ videoDepth: depth === DEFAULT_ANSWER_VIDEO_DEPTH ? undefined : depth });
    actions.start(id, depth, quality);
  };
  const figure = video ? (
    <AnswerVideoFigure video={video} onAgain={() => actions.start(id, video.depth, video.quality)} />
  ) : null;

  if (video?.stage === "making") {
    return {
      figure,
      action: {
        id: ACTION,
        label: `Making a video · ${doingLabel(video)}`,
        icon: Video,
        progress: videoShare(video),
        tint: "violet",
        onClick: () => {},
      },
    };
  }
  if (video?.stage === "ready") return { figure };
  if (off) return { figure, action: { id: ACTION, label: LABEL, icon: Video, off, onClick: () => {} } };
  return {
    figure,
    action: {
      id: ACTION,
      label: LABEL,
      icon: Video,
      onClick: start,
      card: <AnswerVideoCard depth={depth} quality={quality} onPick={pick} onStart={start} />,
      cardCloses: true,
    },
    item: { label: LABEL, onClick: start },
  };
}
