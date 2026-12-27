import type { ComposerAnswerTool } from "../hooks/useComposerAnswer";
import { VideoLessonLink } from "./VideoLessonLink";
import { VideoQualityPicker } from "./VideoQualityPicker";
import { VideoVoiceLine } from "./VideoVoiceLine";

// The Video button's hover card: how to turn it on or back off, how good the
// next video should look, and who will narrate it.
export function VideoAnswerPreview({ on = false, quality }: { on?: boolean; quality?: ComposerAnswerTool["quality"] }) {
  return (
    <div className="w-[318px]">
      <div className="flex flex-col gap-3 px-3.5 pb-3 pt-3">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold leading-[18px] text-[var(--text-primary)]">Answer as a video</span>
            <VideoLessonLink />
          </div>
          <span className="text-[11.5px] leading-4 text-[var(--text-secondary)]">
            {on ? "Click the camera again for text" : "Click the camera or pick a quality to turn it on"}
          </span>
        </div>
        {quality && <VideoQualityPicker {...quality} on={on} />}
      </div>
      <VideoVoiceLine />
    </div>
  );
}
