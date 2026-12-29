import { Video } from "lucide-react";
import { qualityLabel, type VideoQuality } from "../../../videoQuality";

// Over a prompt that asks for a video, in place of the command that does.
export function VideoRequestLabel({ quality }: { quality?: VideoQuality }) {
  return (
    <span className="flex items-center gap-1.5 text-[11.5px] font-medium leading-4 text-[var(--accent-violet-text)]">
      <Video size={12} strokeWidth={2.25} aria-hidden className="shrink-0" />
      {["Video", qualityLabel(quality)].filter(Boolean).join(" · ")}
    </span>
  );
}
