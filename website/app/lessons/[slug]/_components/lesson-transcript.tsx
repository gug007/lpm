import { formatLength } from "@/components/home/lesson-data";
import { PlayGlyph } from "@/components/play-glyph";
import type { TranscriptPart } from "@/lib/lesson-transcript";
import { SeekButton } from "./seek-button";

export function LessonTranscript({ parts }: { parts: TranscriptPart[] }) {
  return (
    <section
      aria-labelledby="transcript-heading"
      className="border-t border-gray-200 pt-10 dark:border-gray-800"
    >
      <h2
        id="transcript-heading"
        className="text-xl font-bold tracking-tight text-gray-900 dark:text-white"
      >
        Transcript
      </h2>
      <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
        The narration, chapter by chapter. Pick a chapter to play from there.
      </p>
      <div className="mt-3.5 space-y-4">
        {parts.map(({ start, name, text }) => (
          <section key={start} aria-label={name}>
            <h3 className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">
              <SeekButton
                start={start}
                label={`Play from ${formatLength(start)}, ${name}`}
                className="-ml-2 flex min-h-11 w-[calc(100%+1rem)] cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-gray-100 dark:hover:bg-white/[0.06]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 dark:bg-white/[0.1]">
                  <PlayGlyph className="ml-px h-4 w-4" />
                </span>
                <span className="shrink-0 font-mono text-[13px] font-normal tabular-nums text-gray-500 dark:text-gray-400">
                  {formatLength(start)}
                </span>
                {name}
              </SeekButton>
            </h3>
            <p className="mt-1 text-pretty text-[15px] leading-relaxed text-gray-700 dark:text-gray-300">
              {text}
            </p>
          </section>
        ))}
      </div>
    </section>
  );
}
