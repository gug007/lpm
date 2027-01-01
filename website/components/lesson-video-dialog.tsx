"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { YouTubeVideo } from "@/components/youtube-video";
import type { YouTubeLessonId } from "@/lib/youtube-lessons";

// A lesson playing large over the page: the visitor keeps their place, and Esc
// takes them back.
export function LessonVideoDialog({
  lesson,
  title,
  start,
  open,
  onClose,
  children,
}: {
  lesson: YouTubeLessonId;
  title: string;
  start?: number;
  open: boolean;
  onClose: () => void;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Focus starts on Close: left to the dialog it lands in the YouTube frame,
  // which keeps Esc to itself.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      closeRef.current?.focus();
    } else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto w-[min(64rem,calc(100vw-2rem),calc((100dvh-8rem)*16/9))] max-w-none overflow-visible bg-transparent p-0 backdrop:bg-gray-950/70 backdrop:backdrop-blur-sm"
    >
      {open && (
        <div className="relative">
          <YouTubeVideo
            lesson={lesson}
            autoPlay
            start={start}
            className="rounded-xl shadow-2xl ring-1 ring-white/10"
          />
          <p className="absolute -top-12 left-0 flex h-10 max-w-[calc(100%-3.5rem)] items-center text-lg font-semibold tracking-tight text-white">
            <span className="truncate">{title}</span>
          </p>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close video"
            className="absolute -top-12 right-0 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
          {children && <div className="absolute top-full left-0 mt-1.5">{children}</div>}
        </div>
      )}
    </dialog>
  );
}
