import { VIDEO_QUALITY_INFO, type VideoQuality } from "../videoQuality";
import { VideoQualityChoice } from "./VideoQualityChoice";
import { VideoQualityDefault } from "./VideoQualityDefault";

// One video's quality on a hover card. Picking doesn't finish the card's job,
// so it stays up, and the prompt being typed keeps the focus.
export function VideoQualityPicker({
  value,
  onPick,
  hint = false,
  className,
}: {
  value: VideoQuality;
  onPick: (quality: VideoQuality) => void;
  /** Say what the quality is like, where nothing below does. */
  hint?: boolean;
  className: string;
}) {
  return (
    <div data-keeps-card onMouseDown={(e) => e.preventDefault()} className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-[3px] leading-tight">
          <span className="text-[12.5px] text-[var(--text-primary)]">Quality</span>
          {hint && (
            <span className="truncate text-[11.5px] text-[var(--text-muted)]">{VIDEO_QUALITY_INFO[value].hint}</span>
          )}
        </span>
        <VideoQualityChoice value={value} onChange={onPick} />
      </div>
      <VideoQualityDefault quality={value} />
    </div>
  );
}
