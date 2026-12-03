import { useReadAloudDock } from "../store/readAloudDock";
import { useTTSStore } from "../store/tts";
import { TTSSeekTrack } from "./TTSSeekTrack";
import { TTSSpeedMenu } from "./TTSSpeedMenu";

// The reading's player when no composer is open to dock it.
export function TTSControls() {
  const status = useTTSStore((s) => s.status);
  const docked = useReadAloudDock((s) => s.docks > 0);
  const stopReading = useTTSStore((s) => s.stopReading);
  const seekBack = useTTSStore((s) => s.seekBack);
  const togglePause = useTTSStore((s) => s.togglePause);

  if (status === "idle" || docked) return null;

  const isPlaying = status === "playing";
  const isLoading = status === "loading";

  return (
    <div className="absolute bottom-8 left-1/2 z-10 -translate-x-1/2">
      <div className="flex w-96 items-center gap-1.5 rounded-full border border-white/[0.08] bg-black/70 px-1.5 py-1 shadow-2xl backdrop-blur-xl">
        <button
          onClick={() => seekBack(5)}
          disabled={isLoading}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white/90 disabled:opacity-40"
        >
          <RewindIcon />
        </button>

        <button
          onClick={togglePause}
          disabled={isLoading}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/15 disabled:opacity-40"
        >
          {isLoading ? <Spinner /> : isPlaying ? <PauseIcon /> : <PlayIcon />}
        </button>

        <TTSSeekTrack
          className="h-1 flex-1 rounded-full bg-white/10"
          fillClassName="rounded-full bg-white/60"
          knobClassName="bg-white"
        />

        <TTSSpeedMenu className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums text-white/50 transition-colors hover:bg-white/10 hover:text-white/90 data-[open=true]:bg-white/15 data-[open=true]:text-white" />

        <button
          onClick={stopReading}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/40 transition-colors hover:bg-white/10 hover:text-white/90"
        >
          <XIcon />
        </button>
      </div>
    </div>
  );
}

function RewindIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M2 12a10 10 0 1 1 3 7.2" strokeLinecap="round" />
      <path d="M2 16v-4h4" strokeLinecap="round" strokeLinejoin="round" />
      <text x="12" y="14.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="7.5" fontWeight="700" fontFamily="system-ui">5</text>
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none">
      <path d="M6 4l14 8-14 8z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none">
      <rect x="5" y="4" width="5" height="16" rx="1" />
      <rect x="14" y="4" width="5" height="16" rx="1" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="animate-spin">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}
