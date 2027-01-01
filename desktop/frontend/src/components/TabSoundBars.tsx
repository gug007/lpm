import { ReadingBars } from "./ReadingBars";

/** The bars a tab shows while a sound plays in it. */
export function TabSoundBars() {
  return (
    <span role="img" aria-label="Playing sound" title="Playing sound" className="flex items-center">
      <ReadingBars playing className="text-[var(--accent-blue)]" />
    </span>
  );
}
