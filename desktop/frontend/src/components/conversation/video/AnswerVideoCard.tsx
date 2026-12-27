import { useEffect } from "react";
import { ANSWER_VIDEO_DEPTHS, type AnswerVideoDepth } from "../../../conversation/answerVideo";
import { peerSlugOf } from "../../../peer/markers";
import { HERE, refreshVideoSetup, useVideoSetupOf } from "../../../store/videoSetup";
import { ANSWER_VIDEO_WAIT, type VideoQuality } from "../../../videoQuality";
import { isVideoSetUp } from "../../../videoSetup";
import { BTN_PRIMARY_TONE } from "../../ui/buttons";
import { VideoLessonLink } from "../../VideoLessonLink";
import { VideoQualityPicker } from "../../VideoQualityPicker";
import { VideoVoiceLine } from "../../VideoVoiceLine";
import { useConversationScope } from "../conversationScope";
import { AnswerVideoDepthRow } from "./AnswerVideoDepthRow";

/** What the card has picked for the one video it starts; unset for the usual. */
export interface AnswerVideoPick {
  depth?: AnswerVideoDepth;
  quality?: VideoQuality;
}

// What resting on an answer's Video button shows: how deep the video goes, how
// good it looks, the button that starts it, and who will narrate it. What's
// picked goes with the card, so the next video starts with the usual ones. Before
// the one-time setup it only says that comes first. The narrator is this
// computer's, so it's left out for a chat on another.
export function AnswerVideoCard({
  depth,
  quality,
  onPick,
  onStart,
}: {
  depth: AnswerVideoDepth;
  quality: VideoQuality;
  /** Adds to what's picked; null drops it all. */
  onPick: (pick: AnswerVideoPick | null) => void;
  onStart: () => void;
}) {
  const { projectName } = useConversationScope();
  const computer = peerSlugOf(projectName) ?? HERE;
  const parts = useVideoSetupOf(computer, (s) => s.parts);
  const unknown = parts === null;
  useEffect(() => {
    if (unknown) void refreshVideoSetup(computer);
  }, [unknown, computer]);
  useEffect(() => () => onPick(null), [onPick]);

  if (parts && !isVideoSetUp(parts)) {
    return <span className="block px-2.5 py-1.5 text-[var(--text-primary)]">Explain in a video · one-time setup first</span>;
  }
  const { length, minutes } = ANSWER_VIDEO_DEPTHS.find((option) => option.id === depth)!;
  return (
    <div className="w-[318px] text-[var(--text-primary)]">
      <div className="flex flex-col gap-3 px-3.5 pb-3.5 pt-3">
        <div data-keeps-card onMouseDown={(e) => e.preventDefault()} className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="whitespace-nowrap text-[13px] font-semibold leading-[18px]">Explain this answer in a video</span>
            <VideoLessonLink short />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium leading-4 text-[var(--text-secondary)]">Explanation</span>
            <div role="group" aria-label="Explanation" className="flex flex-col gap-0.5 rounded-[9px] bg-[var(--bg-primary)] p-[3px]">
              {ANSWER_VIDEO_DEPTHS.map((option) => (
                <AnswerVideoDepthRow
                  key={option.id}
                  name={option.name}
                  length={option.length}
                  on={option.id === depth}
                  onPick={() => onPick({ depth: option.id })}
                />
              ))}
            </div>
          </div>
          <VideoQualityPicker value={quality} onPick={(next) => onPick({ quality: next })} normalTag={ANSWER_VIDEO_WAIT} />
        </div>
        <button
          type="button"
          onClick={onStart}
          className={`h-[34px] w-full rounded-lg text-[12.5px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)] ${BTN_PRIMARY_TONE}`}
        >
          Make a {length} video
        </button>
      </div>
      {computer === HERE && <VideoVoiceLine minutes={minutes} />}
    </div>
  );
}
