import { BarChart3 } from "lucide-react";
import type { UsageMachine } from "../../types";
import { BTN_SECONDARY } from "../ui/buttons";
import { EmptyState } from "../ui/EmptyState";
import { CARD_CLASS } from "../ui/fields";
import { providerMeta } from "./statsDerive";
import { statsEmptyText } from "./statsEmptyText";
import { useEarlierUsage } from "./useEarlierUsage";

interface StatsEmptyProps {
  days: number;
  machine: string;
  machines: UsageMachine[];
  /** Tokens used in the period just before this one, when known. */
  before?: number;
  onPeriod: (days: number) => void;
}

export function StatsEmpty({ days, machine, machines, before, onPeriod }: StatsEmptyProps) {
  const earlier = useEarlierUsage(days, machine, before);
  const { title, body, action } = statsEmptyText({ days, machine, machines, earlier });
  const never = days === 0 || earlier === null;

  return (
    <div className={CARD_CLASS}>
      <EmptyState icon={<BarChart3 size={20} strokeWidth={1.8} />} title={title} body={body}>
        {action && typeof earlier === "number" && (
          <button
            type="button"
            onClick={() => onPeriod(earlier)}
            className={`${BTN_SECONDARY} mt-4 bg-[var(--bg-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]`}
          >
            {action}
          </button>
        )}
        {never && (
          <div className="mt-4 flex items-center gap-4 text-[12px] text-[var(--text-secondary)]">
            {(["claude", "codex"] as const).map((key) => {
              const meta = providerMeta(key);
              return (
                <span key={key} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
                  {meta.label}
                </span>
              );
            })}
          </div>
        )}
      </EmptyState>
    </div>
  );
}
