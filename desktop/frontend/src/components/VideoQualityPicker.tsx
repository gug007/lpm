import { useNoVideoQuality } from "../hooks/useVideoQuality";
import { VIDEO_QUALITIES, VIDEO_QUALITY_INFO, type VideoQuality } from "../videoQuality";
import { VideoQualityLevel } from "./VideoQualityLevel";
import { VideoQualityNote } from "./VideoQualityNote";

// One video's quality on a hover card, saying it's the picture alone that
// changes. The prompt being typed keeps the focus.
export function VideoQualityPicker({
  value,
  onPick,
  on = true,
  normalTag = VIDEO_QUALITY_INFO.normal.tag,
}: {
  value: VideoQuality;
  onPick: (quality: VideoQuality) => void;
  /** There's a video to make: without one, picking a quality asks for it. */
  on?: boolean;
  /** Under Normal, where there's more to say than that it suits most videos. */
  normalTag?: string;
}) {
  const none = useNoVideoQuality();
  return (
    <div onMouseDown={(e) => e.preventDefault()} className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 whitespace-nowrap text-[11px] leading-4">
        <span className="font-medium text-[var(--text-secondary)]">Picture quality</span>
        <span className="text-[var(--text-muted)]">Same explanation at every level</span>
      </div>
      <div role="group" aria-label="Picture quality" className="grid grid-cols-3 gap-[3px] rounded-[9px] bg-[var(--bg-primary)] p-[3px]">
        {VIDEO_QUALITIES.map((quality) => (
          <VideoQualityLevel
            key={quality}
            quality={quality}
            tag={quality === "normal" ? normalTag : VIDEO_QUALITY_INFO[quality].tag}
            picked={quality === value}
            waiting={!on}
            disabled={none && quality !== "normal"}
            onPick={() => onPick(quality)}
          />
        ))}
      </div>
      <VideoQualityNote quality={value} />
    </div>
  );
}
