"use client";

import type { ReactNode } from "react";
import { useLessonSeek } from "./lesson-seek";

export function SeekButton({
  start,
  label,
  className,
  children,
}: {
  start: number;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const { seekTo } = useLessonSeek();
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => seekTo(start)}
      className={className}
    >
      {children}
    </button>
  );
}
