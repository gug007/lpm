import { Fragment } from "react";

export type LineSegment = { id: string; text: string; className: string };
export type LineSeparator = { text: string; className: string };
export type PreviewLine = { segments: LineSegment[]; empty: string; hidden: string[] };

export function LineSegments({
  segments,
  separator,
  tagged = false,
}: {
  segments: LineSegment[];
  separator: LineSeparator;
  tagged?: boolean;
}) {
  const mark = separator.text.trimEnd();
  const gap = separator.text.slice(mark.length);
  const last = segments.length - 1;
  return segments.map((segment, index) => (
    <Fragment key={segment.id}>
      <span className="inline-block max-w-full [overflow-wrap:anywhere]">
        <span
          data-seg={tagged ? segment.id : undefined}
          className={`rounded-[3px] box-decoration-clone ${segment.className}`}
        >
          {segment.text}
        </span>
        {index < last && mark && <span className={separator.className}>{mark}</span>}
      </span>
      {index < last && gap}
    </Fragment>
  ));
}
