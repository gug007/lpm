import type { CleaningStep } from "../../diskItems";
import { CARD_CLASS } from "../ui/fields";
import { DiskSection } from "./DiskSection";

const TONES: Record<CleaningStep["tone"], string> = {
  freed: "text-[var(--accent-green-text)]",
  now: "text-[var(--accent-cyan-text)]",
  quiet: "text-[var(--text-muted)]",
};

export function DiskSteps({ title, steps }: { title: string; steps: CleaningStep[] }) {
  return (
    <DiskSection title={title}>
      <ul className={`divide-y divide-[var(--border)] ${CARD_CLASS}`}>
        {steps.map((step) => (
          <li key={step.id} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2 text-[13px]">
            <span className="font-medium text-[var(--text-primary)]">{step.name}</span>
            <span className={`text-[12px] tabular-nums ${TONES[step.tone]}`}>{step.status}</span>
          </li>
        ))}
      </ul>
    </DiskSection>
  );
}
