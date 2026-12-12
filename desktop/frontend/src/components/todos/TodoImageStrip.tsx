import { useState } from "react";
import { todoImageLabel } from "../../todoImages";
import { ImageLightbox } from "../ImageLightbox";
import { TodoImageThumb } from "./TodoImageThumb";

// The images a to-do hands its agent, under its prompt: each opens full size.
export function TodoImageStrip({ paths }: { paths: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (paths.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {paths.map((path, i) => (
        <button
          key={`${i}:${path}`}
          type="button"
          onClick={() => setOpen(i)}
          aria-label={`Open ${todoImageLabel(i + 1)}`}
          className="group flex w-[6.25rem] flex-col gap-1 text-left"
        >
          <span className="relative h-16 w-full overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] transition-colors group-hover:border-[var(--text-muted)]">
            <TodoImageThumb key={path} path={path} iconSize={16} />
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">{todoImageLabel(i + 1)}</span>
        </button>
      ))}
      {open !== null && paths[open] !== undefined && (
        <ImageLightbox paths={paths} start={open} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
