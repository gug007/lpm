import { DictationWaveform } from "../dictation/DictationWaveform";

interface TalkVoiceTraceProps {
  // The recording has ended and is being transcribed.
  frozen: boolean;
  // Something is being waited on: the line under the trace runs.
  busy: boolean;
  // How far the wait has got, 0…1, when VoiceToText knows.
  progress: number | null;
}

// The take while it's spoken: the level trace, and under it the line that
// runs while VoiceToText starts up or writes the words down. No words show
// until they're final. The card's header already shows the red dot, so the
// trace goes without its record head, and the line sits over the bottom
// padding so the trace stays centered in the box.
export function TalkVoiceTrace({ frozen, busy, progress }: TalkVoiceTraceProps) {
  return (
    <div aria-hidden className="relative flex py-2">
      <DictationWaveform frozen={frozen} head={false} className="h-10" />
      {busy && (
        <div className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden rounded-full bg-[var(--dictation-track)]">
          <div
            className="dictation-progress h-full rounded-full bg-[var(--dictation-ink)]"
            data-indeterminate={progress == null || undefined}
            style={progress != null ? { width: `${Math.round(progress * 100)}%` } : undefined}
          />
        </div>
      )}
    </div>
  );
}
