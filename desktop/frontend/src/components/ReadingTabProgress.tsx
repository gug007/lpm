import { useTTSStore } from "../store/tts";

// How far the reading of this tab's reply has got, as a line along its bottom.
export function ReadingTabProgress({ terminalId }: { terminalId: string }) {
  const progress = useTTSStore((s) =>
    s.origin?.terminalId === terminalId && s.status !== "idle" && s.status !== "loading" ? s.progress : null,
  );
  const playing = useTTSStore((s) => s.status === "playing");
  if (progress === null) return null;
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-150 ${
        playing ? "bg-[var(--accent-blue)]" : "bg-[var(--text-muted)]"
      }`}
      style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
    />
  );
}
