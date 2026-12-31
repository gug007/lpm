import { useDictationStore } from "../../store/dictation";

// How far the model's download or load has got before the take can start.
export function DictationLoading() {
  const phase = useDictationStore((s) => s.phase);
  const modelName = useDictationStore((s) => s.modelName);
  const progress = useDictationStore((s) => s.progress);
  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 pr-1">
      <div className="flex items-baseline justify-between gap-2 text-[11.5px] leading-none">
        <span className="truncate text-[var(--dictation-muted)]">
          {phase === "connecting" || !modelName ? "Starting VoiceToText…" : `Loading ${modelName}…`}
        </span>
        {progress != null && (
          <span className="shrink-0 tabular-nums text-[var(--dictation-muted)]">{Math.round(progress * 100)}%</span>
        )}
      </div>
      <div className="h-[2px] overflow-hidden rounded-full bg-[var(--dictation-track)]">
        <div
          className="dictation-progress h-full rounded-full bg-[var(--dictation-ink)]"
          data-indeterminate={progress == null || undefined}
          style={progress != null ? { width: `${Math.round(progress * 100)}%` } : undefined}
        />
      </div>
    </div>
  );
}
