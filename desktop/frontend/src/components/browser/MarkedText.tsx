import { titleParts, type Range } from "../../palette/match";

/** Text with the parts that were searched for standing out. */
export function MarkedText({ text, marks }: { text: string; marks: readonly Range[] }) {
  return titleParts(text, marks).map((part, i) =>
    part.match ? (
      <span key={i} className="font-semibold text-[var(--text-primary)]">
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );
}
