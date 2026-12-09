"use client";

import { useEffect, useState } from "react";
import { formatLength, OVERVIEW_LESSON } from "@/components/home/lesson-data";
import { LESSON_CHAPTERS } from "@/lib/youtube-chapters";
import type { YouTubeLessonId } from "@/lib/youtube-lessons";
import { loadedText } from "./demo-load-text";
import type { DemoLoad } from "./use-demo-frame";

// Long enough that a normal connection never sees the way out.
const OFFER_AFTER_MS = 6000;

type Props = {
  load: DemoLoad;
  // The video on offer for a slow load. Without one the status only reports.
  lesson?: YouTubeLessonId;
  onWatch?: () => void;
};

export function DemoLoadStatus({ load, lesson, onWatch }: Props) {
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    if (!lesson) return;
    const timer = window.setTimeout(() => setOffered(true), OFFER_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [lesson]);

  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <span className="text-sm text-[#e5e5e5]">
        {load.starting ? "Starting lpm in your browser" : "Loading lpm into this page"}
      </span>
      <span className="text-[13px] tabular-nums text-[#919191]">
        {load.starting ? "Opening the sample workspace" : loadedText(load)}
      </span>
      {/* Holds its space from the start, so nothing jumps when it shows. */}
      {lesson && (
        <button
          type="button"
          onClick={onWatch}
          className={`mt-3.5 inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-[#919191] transition-[opacity,background-color] duration-300 hover:bg-white/[0.06] ${
            offered ? "opacity-100" : "invisible opacity-0"
          }`}
        >
          Slow connection?
          <span className="text-[#e5e5e5] underline underline-offset-[3px]">
            {lesson === OVERVIEW_LESSON.lesson
              ? "Watch the 3-minute tour"
              : "Watch the video"}
          </span>
          <span className="tabular-nums">
            {formatLength(LESSON_CHAPTERS[lesson].seconds)}
          </span>
        </button>
      )}
    </div>
  );
}
