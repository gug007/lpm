import { useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { STOP_HINT, useReadAloudControls } from "../hooks/useReadAloudControls";
import { useTTSStore } from "../store/tts";
import { useVoiceOffer, useVoiceOfferPlace } from "../store/voiceOffer";
import { lastAtOrBefore } from "../tts/timedWords";
import { BackToReading } from "./BackToReading";
import { ReadAloudOffer } from "./ReadAloudOffer";
import { ReadingBars } from "./ReadingBars";
import { ReadingClock } from "./ReadingClock";
import { ReadingSectionMenu } from "./ReadingSectionMenu";
import { ReadingSectionTrack } from "./ReadingSectionTrack";
import { ReadingTransport } from "./ReadingTransport";
import { TTSSpeedMenu } from "./TTSSpeedMenu";
import { BTN_PRIMARY_TONE } from "./ui/buttons";
import { Tooltip } from "./ui/Tooltip";
import type { FileReading } from "./useFileReading";

const QUIET =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-[var(--text-muted)]";
const OVER_PAGE = "pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center px-4 pb-6 @container";
const SURFACE =
  "pointer-events-auto border border-[color-mix(in_srgb,var(--text-primary)_16%,var(--bg-secondary))] bg-[var(--bg-secondary)] shadow-[0_14px_44px_rgba(0,0,0,0.3)]";

// A file's reading, floating over the bottom of its page: the section being
// heard, which opens the list of them, how far it has got, and the controls.
// With no voice installed to read with, it offers one. In a narrow viewer the
// track and the time step aside.
export function FileReadingPlayer({ file, name }: { file: FileReading; name: string }) {
  const { loading, playing, stop } = useReadAloudControls();
  const held = useTTSStore((s) => s.held);
  const current = useTTSStore((s) => lastAtOrBefore(file.sections, (section) => section.start, s.at ?? 0));
  const offered = useVoiceOffer((s) => s.pending?.source === file.source);
  const sectionButton = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false);
  useVoiceOfferPlace(true);

  if (!file.reading) {
    if (!offered) return null;
    return (
      <div className={OVER_PAGE}>
        <div className={`${SURFACE} flex w-full max-w-[760px] overflow-hidden rounded-xl`}>
          <ReadAloudOffer />
        </div>
      </div>
    );
  }

  const sectioned = file.sections.length > 1;
  const label = held
    ? "Paused while you dictate"
    : loading
      ? "Preparing voice…"
      : ((sectioned && current?.name) || name);

  return (
    <div className={OVER_PAGE}>
      <div className="relative flex w-full max-w-[620px] justify-center">
        <BackToReading scroller={{ current: file.page }} className="pointer-events-auto bottom-full mb-3" />
        <div
          role="group"
          aria-label="Reading aloud"
          className={`${SURFACE} flex h-[50px] w-full items-center gap-1.5 rounded-full pl-3 pr-2.5`}
        >
          <ReadingTransport iconSize={14} playClassName={`h-7 w-7 ${BTN_PRIMARY_TONE}`} buttonClassName={QUIET} />
          <ReadingBars
            playing={playing}
            className={`ml-1 ${playing ? "text-[var(--accent-blue)]" : "text-[var(--text-muted)]"}`}
          />
          {sectioned ? (
            <button
              ref={sectionButton}
              type="button"
              aria-haspopup="menu"
              aria-expanded={menu}
              title="Go to a section"
              onClick={() => setMenu((open) => !open)}
              className={`flex h-7 min-w-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)] @md:max-w-[220px] @md:shrink-0 ${menu ? "bg-[var(--bg-active)]" : ""}`}
            >
              <span className="truncate">{label}</span>
              <ChevronDown size={12} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
            </button>
          ) : (
            <span className="min-w-0 truncate px-2 text-[13px] font-medium text-[var(--text-primary)] @md:max-w-[220px] @md:shrink-0">
              {label}
            </span>
          )}
          <ReadingSectionTrack sections={file.sections} className="hidden min-w-0 flex-1 @md:flex" />
          <span className="flex-1 @md:hidden" />
          <ReadingClock className="ml-1 hidden text-[12px] text-[var(--text-muted)] @md:inline" />
          <TTSSpeedMenu className="shrink-0 rounded-full bg-[var(--bg-active)] px-2 py-0.5 text-[12px] font-medium tabular-nums text-[var(--text-primary)] transition-opacity hover:opacity-85 data-[open=true]:bg-[var(--text-primary)] data-[open=true]:text-[var(--bg-primary)]" />
          <Tooltip content={STOP_HINT}>
            <button type="button" aria-label="Stop reading" onClick={stop} className={QUIET}>
              <X size={14} aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
        {menu && sectioned && sectionButton.current && (
          <ReadingSectionMenu
            sections={file.sections}
            current={current}
            anchor={sectionButton.current}
            onClose={() => setMenu(false)}
          />
        )}
      </div>
    </div>
  );
}
