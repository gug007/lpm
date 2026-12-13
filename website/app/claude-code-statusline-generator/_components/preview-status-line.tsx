"use client";

import { LineSegments, type LineSeparator, type PreviewLine } from "./line-segments";
import { useSegmentFlash } from "./preview-use-flash";

function renderLine(line: PreviewLine, separator: LineSeparator, tagged: boolean) {
  if (line.segments.length === 0) return <span className="text-zinc-400">{line.empty}</span>;
  return <LineSegments segments={line.segments} separator={separator} tagged={tagged} />;
}

const WRAP = "min-h-10 whitespace-pre-wrap";
const SINGLE =
  "overflow-hidden whitespace-pre [mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)]";

export function PreviewStatusLine({
  line,
  ghosts,
  separator,
  flashColor,
  label,
  singleLine,
}: {
  line: PreviewLine;
  ghosts: PreviewLine[];
  separator: LineSeparator;
  flashColor: string;
  label?: string;
  singleLine: boolean;
}) {
  const ref = useSegmentFlash<HTMLParagraphElement>(line.segments, flashColor);
  return (
    <div className={`grid ${singleLine ? SINGLE : WRAP}`}>
      {ghosts.map((ghost, index) => (
        <p key={index} aria-hidden className="invisible col-start-1 row-start-1">
          {renderLine(ghost, separator, false)}
        </p>
      ))}
      <p
        ref={ref}
        role={label ? "status" : undefined}
        aria-label={label}
        className="col-start-1 row-start-1"
      >
        {renderLine(line, separator, true)}
      </p>
    </div>
  );
}
