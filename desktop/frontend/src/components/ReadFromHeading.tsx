import { useContext } from "react";
import { Play } from "lucide-react";
import { PageReaderContext } from "./pageReader";

// Beside a heading of a rendered file while it's pointed at: reads the file
// aloud from there. The heading is a `group/heading` with a place for it.
export function ReadFromHeading() {
  const reader = useContext(PageReaderContext);
  if (!reader) return null;
  return (
    <button
      type="button"
      aria-label="Read from here"
      title="Read from here"
      onClick={(e) => {
        const heading = e.currentTarget.closest("h1, h2, h3");
        if (heading) reader.readFromHeading(heading);
      }}
      className="absolute -left-7 top-[calc(0.5lh-11px)] flex h-[22px] w-[22px] select-none items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] opacity-0 transition-opacity hover:bg-[var(--bg-hover)] focus-visible:opacity-100 group-hover/heading:opacity-100"
    >
      <Play size={9} fill="currentColor" aria-hidden="true" className="translate-x-px" />
    </button>
  );
}
