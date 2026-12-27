import { VIDEO_QUALITY_INFO, type VideoQuality } from "../videoQuality";

// One quality on a video card: its name over what it's best at. Picked, it's lit;
// `waiting`, it's only outlined, as the one a video would use once turned on.
export function VideoQualityLevel({
  quality,
  tag,
  picked,
  waiting,
  disabled,
  onPick,
}: {
  quality: VideoQuality;
  tag: string;
  picked: boolean;
  waiting: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  const tone = !picked
    ? "border-transparent text-[var(--text-muted)] enabled:hover:bg-[var(--bg-hover)]"
    : waiting
      ? "border-[color-mix(in_srgb,var(--text-muted)_65%,transparent)] text-[var(--text-muted)] enabled:hover:bg-[var(--bg-hover)]"
      : "border-[var(--accent-violet)] bg-[color-mix(in_srgb,var(--accent-violet)_18%,transparent)] text-[var(--text-secondary)]";
  return (
    <button
      type="button"
      aria-pressed={picked && !waiting}
      disabled={disabled}
      onClick={onPick}
      className={`flex min-w-0 flex-col items-center rounded-md border px-1 py-[5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40 disabled:opacity-40 ${tone}`}
    >
      <span className="text-[12px] font-semibold leading-4 text-[var(--text-primary)]">{VIDEO_QUALITY_INFO[quality].name}</span>
      <span className="max-w-full truncate text-[10.5px] leading-[14px]">{tag}</span>
    </button>
  );
}
