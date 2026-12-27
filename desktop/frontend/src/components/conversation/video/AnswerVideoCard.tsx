import { useEffect } from "react";
import { ANSWER_VIDEO_DEPTHS, type AnswerVideoDepth } from "../../../conversation/answerVideo";
import { peerSlugOf } from "../../../peer/markers";
import { HERE, refreshVideoSetup, useVideoSetupOf } from "../../../store/videoSetup";
import { VIDEO_QUALITY_INFO, type VideoQuality } from "../../../videoQuality";
import { isVideoSetUp } from "../../../videoSetup";
import { VideoQualityPicker } from "../../VideoQualityPicker";
import { VideoVoiceLine } from "../../VideoVoiceLine";
import { useConversationScope } from "../conversationScope";
import { AnswerVideoDepthRow } from "./AnswerVideoDepthRow";

// What resting on an answer's Video button shows: how good the video looks, how
// deep it goes, one click from starting it, and who will narrate it. A quality
// picked goes with the card, so the next video starts with the usual one. Before
// the one-time setup it only says that comes first. The narrator is this
// computer's, so it's left out for a chat on another.
export function AnswerVideoCard({
  depth,
  quality,
  onQuality,
  onStart,
}: {
  depth: AnswerVideoDepth;
  quality: VideoQuality;
  onQuality: (quality: VideoQuality | null) => void;
  onStart: (depth: AnswerVideoDepth) => void;
}) {
  const { projectName } = useConversationScope();
  const computer = peerSlugOf(projectName) ?? HERE;
  const parts = useVideoSetupOf(computer, (s) => s.parts);
  const unknown = parts === null;
  useEffect(() => {
    if (unknown) void refreshVideoSetup(computer);
  }, [unknown, computer]);
  useEffect(() => () => onQuality(null), [onQuality]);

  if (parts && !isVideoSetUp(parts)) {
    return <span className="block px-2.5 py-1.5 text-[var(--text-primary)]">Explain in a video · one-time setup first</span>;
  }
  return (
    <span className="flex w-[292px] flex-col text-[var(--text-primary)]">
      <span className="flex flex-col px-1.5 pb-0.5 pt-1.5">
        <span className="flex h-7 items-center px-2 text-[11.5px] text-[var(--text-muted)]">Explain this answer in a video</span>
        <VideoQualityPicker value={quality} onPick={onQuality} className="mb-1 border-b border-[var(--border)] px-2 pb-1.5" />
        <span role="group" aria-label="How far it goes" className="flex flex-col">
          {ANSWER_VIDEO_DEPTHS.map((option) => (
            <AnswerVideoDepthRow
              key={option.id}
              name={option.name}
              length={option.length}
              on={option.id === depth}
              onPick={() => onStart(option.id)}
            />
          ))}
        </span>
        <span className="px-2 pb-2 pt-1 text-[11.5px] leading-[1.45] text-[var(--text-muted)]">
          {VIDEO_QUALITY_INFO[quality].wait}
        </span>
      </span>
      {computer === HERE && <VideoVoiceLine />}
    </span>
  );
}
