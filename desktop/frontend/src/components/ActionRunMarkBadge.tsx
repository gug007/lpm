import { Check, Loader2, X } from "lucide-react";
import type { ReactNode } from "react";
import { latestRunMark, useActionRunMarks } from "../store/actionRunMarks";
import { useRunBehind } from "../store/actionRuns";

const SHAPE =
  "absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full shadow-[0_0_0_2px_var(--bg-primary)]";

// The corner mark a quick action's button carries: a spinner while a run goes
// on with its card closed, then green when it passed or red when it failed. The
// spinner and a failure bring the run's output back. A menu's button carries
// the mark of the item that ran.
export function ActionRunMarkBadge({ runKeys }: { runKeys: readonly string[] }) {
  const behind = useRunBehind(runKeys);
  const mark = useActionRunMarks((s) => latestRunMark(s.marks, runKeys));
  if (behind) {
    return (
      <OpensOutput
        label={`${behind.run.label} is still running. Show its output`}
        onOpen={() => behind.run.reopen?.()}
        className="bg-[var(--bg-secondary)] text-[var(--accent-cyan)]"
      >
        <Loader2 size={11} strokeWidth={3} className="animate-spin" />
      </OpensOutput>
    );
  }
  if (!mark) return null;
  const reopen = mark.reopen;
  const tone = `text-white ${mark.ok ? "bg-[var(--accent-green)]" : "bg-[var(--accent-red)]"}`;
  const glyph = mark.ok ? <Check size={9} strokeWidth={3.5} /> : <X size={9} strokeWidth={3.5} />;
  if (!reopen) {
    return (
      <span role="img" aria-label={mark.ok ? "Last run passed" : "Last run failed"} className={`pointer-events-none ${SHAPE} ${tone}`}>
        {glyph}
      </span>
    );
  }
  return (
    <OpensOutput label="Last run failed. Show its output" title="Last run failed · show its output" onOpen={reopen} className={tone}>
      {glyph}
    </OpensOutput>
  );
}

function OpensOutput({
  label,
  title,
  onOpen,
  className,
  children,
}: {
  label: string;
  title?: string;
  onOpen: () => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <span
      role="button"
      aria-label={label}
      title={title}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      className={`cursor-pointer transition-transform hover:scale-125 ${SHAPE} ${className}`}
    >
      {children}
    </span>
  );
}
