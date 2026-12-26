import { useNoVideoQuality } from "../hooks/useVideoQuality";
import { VIDEO_QUALITIES, VIDEO_QUALITY_INFO, type VideoQuality } from "../videoQuality";
import { SegmentedControl } from "./ui/SegmentedControl";

// Low, Normal or High. An explaincast that can't make them apart leaves only
// Normal to pick.
export function VideoQualityChoice({ value, onChange }: { value: VideoQuality; onChange: (quality: VideoQuality) => void }) {
  const none = useNoVideoQuality();
  return (
    <SegmentedControl
      compact
      ariaLabel="Video quality"
      value={value}
      options={VIDEO_QUALITIES.map((quality) => ({
        value: quality,
        label: VIDEO_QUALITY_INFO[quality].name,
        disabled: none && quality !== "normal",
      }))}
      onChange={onChange}
    />
  );
}
