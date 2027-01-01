import { useSeekTrack } from "../hooks/useSeekTrack";
import { useTTSStore } from "../store/tts";
import { trackSections, type ReadingSection } from "../tts/readingSections";

// How far a file's reading has got, cut at the file's headings, and where a
// click or an arrow key takes it.
export function ReadingSectionTrack({
  sections,
  className = "",
}: {
  sections: readonly ReadingSection[];
  className?: string;
}) {
  const { pct, slider } = useSeekTrack();
  const length = useTTSStore((s) => s.text.length);
  const at = (pct / 100) * length;
  const spans = trackSections(sections, length).map(({ name, start }, i, cuts) => ({
    name,
    start: i === 0 ? 0 : start,
    end: cuts[i + 1]?.start ?? length,
  }));
  return (
    <div {...slider} className={`group flex h-6 cursor-pointer items-center gap-[3px] rounded outline-none ${className}`}>
      {spans.map(({ name, start, end }) => (
        <div
          key={start}
          title={name}
          style={{ flexGrow: end - start }}
          className="flex h-full min-w-[3px] basis-0 items-center"
        >
          <div className="h-1 w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--text-primary)_20%,transparent)] transition-[height] group-hover:h-1.5 group-focus-visible:h-1.5">
            <div
              className="h-full bg-[var(--accent-blue)]"
              style={{ width: `${Math.min(1, Math.max(0, (at - start) / Math.max(1, end - start))) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
