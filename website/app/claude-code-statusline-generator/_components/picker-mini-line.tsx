import { LineSegments, type LineSeparator, type PreviewLine } from "./line-segments";

export function PickerMiniLine({ line, separator }: { line: PreviewLine; separator: LineSeparator }) {
  return (
    <span className="block rounded-lg bg-[#080808] px-2.5 py-1.5 ring-1 ring-black/5 dark:ring-white/[0.06]">
      <span className="line-clamp-2 font-mono text-[11px] leading-4">
        {line.segments.length === 0 ? (
          <span className="text-zinc-600">empty</span>
        ) : (
          <LineSegments segments={line.segments} separator={separator} />
        )}
      </span>
    </span>
  );
}
