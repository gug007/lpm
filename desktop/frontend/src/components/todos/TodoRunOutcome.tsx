import { Check, X } from "lucide-react";
import { useActionRunMarks } from "../../store/actionRunMarks";
import { useAppStore } from "../../store/app";
import { actionLabel, lastRunSince } from "../../todoResult";

const TONE = {
  ok: "text-[var(--accent-green-text)] bg-[color-mix(in_srgb,var(--accent-green)_14%,transparent)]",
  failed: "text-[var(--accent-red-text)] bg-[color-mix(in_srgb,var(--accent-red)_14%,transparent)]",
};

// How the last action run where the to-do ran ended, when one ran since it
// started: "Run Tests passed".
export function TodoRunOutcome({ project, since }: { project: string; since: number }) {
  const marks = useActionRunMarks((s) => s.marks);
  const run = lastRunSince(marks, project, since);
  const name = run?.name;
  const label = useAppStore((s) => {
    const actions = s.projects.find((p) => p.name === project)?.actions;
    return name && actions ? actionLabel(actions, name) : name;
  });
  if (!run) return null;
  return (
    <span
      className={`inline-flex h-5 min-w-0 shrink items-center gap-1 rounded px-1.5 text-[11px] font-medium ${
        run.ok ? TONE.ok : TONE.failed
      }`}
    >
      {run.ok ? <Check size={11} strokeWidth={3} aria-hidden /> : <X size={11} strokeWidth={3} aria-hidden />}
      <span className="truncate">
        {label} {run.ok ? "passed" : "failed"}
      </span>
    </span>
  );
}
