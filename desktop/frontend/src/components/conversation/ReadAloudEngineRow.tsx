import { AudioLines, Check, ChevronRight, Play } from "lucide-react";
import type { ReadAloudEngine } from "../../tts/readAloudEngines";

// One engine in the Read aloud card, as a menu row: a check on the one in use
// (sound bars while it reads), its name, the voice it reads in, and its price,
// or what it still needs. Pointing at one it can switch to shows ▶.
export function ReadAloudEngineRow({
  engine,
  on,
  reading,
  onPick,
}: {
  engine: ReadAloudEngine;
  on: boolean;
  reading: boolean;
  onPick: () => void;
}) {
  const { name, voice, price, blocked } = engine;
  const playable = !blocked && !(on && reading);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={[name, voice, blocked?.label ?? price].filter(Boolean).join(", ")}
      onClick={onPick}
      className="group/engine flex h-8 w-full items-center gap-2 rounded-md px-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
    >
      <span className="flex w-3.5 shrink-0 justify-center text-[var(--accent-blue)]">
        {on && (reading ? <AudioLines size={14} aria-hidden /> : <Check size={14} strokeWidth={2.5} aria-hidden />)}
      </span>
      <span className={`w-[54px] shrink-0 text-[13px] text-[var(--text-primary)] ${on ? "font-semibold" : ""}`}>{name}</span>
      <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--text-muted)]">{voice}</span>
      <span className={`shrink-0 text-[12px] ${blocked ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]"}`}>
        {blocked?.label ?? price}
      </span>
      <span className="flex w-3 shrink-0 justify-center text-[var(--text-secondary)]">
        {blocked && !blocked.busy && <ChevronRight size={12} aria-hidden />}
        {playable && (
          <Play
            size={10}
            fill="currentColor"
            aria-hidden
            className="text-[var(--text-primary)] opacity-0 transition-opacity group-hover/engine:opacity-100"
          />
        )}
      </span>
    </button>
  );
}
