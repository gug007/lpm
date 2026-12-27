import { CircleAlert, CircleCheck } from "lucide-react";
import { useNoVideoQuality, useUsualVideoQuality } from "../hooks/useVideoQuality";
import { saveSettings } from "../store/settings";
import { savedVideoQuality, VIDEO_QUALITY_INFO, type VideoQuality } from "../videoQuality";

// Under a quality picked for one video: whether its on-screen text gets checked,
// and that it's the usual one, or a button that makes it so.
export function VideoQualityNote({ quality }: { quality: VideoQuality }) {
  const usual = useUsualVideoQuality();
  const none = useNoVideoQuality();
  const line = "flex h-[18px] items-center text-[11px] leading-[18px]";
  if (none) return <span className={`${line} text-[var(--text-muted)]`}>Update the explaincast skill to pick a quality</span>;
  const Mark = quality === "low" ? CircleAlert : CircleCheck;
  return (
    <span className={`${line} justify-between gap-2 whitespace-nowrap`}>
      <span className="flex min-w-0 items-center gap-[5px] text-[var(--text-secondary)]">
        <Mark
          aria-hidden
          size={12}
          className={`shrink-0 ${quality === "low" ? "text-[var(--accent-amber-text)]" : "text-[var(--accent-green-text)]"}`}
        />
        <span className="truncate">{VIDEO_QUALITY_INFO[quality].check}</span>
      </span>
      {quality === usual ? (
        <span className="shrink-0 text-[var(--text-muted)]">Your default</span>
      ) : (
        <button
          type="button"
          onClick={() => void saveSettings({ videoQuality: savedVideoQuality(quality) })}
          className="-mr-1 h-full shrink-0 rounded-[5px] px-1 font-medium text-[var(--accent-violet-text)] transition-colors hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40"
        >
          Make default
        </button>
      )}
    </span>
  );
}
