import { Clock, OctagonAlert, ShieldCheck } from "lucide-react";
import { updateVerdict, verdictLine, type UpdateImpact } from "../updateImpact";

const VERDICT_STYLE = {
  safe: { Icon: ShieldCheck, tone: "text-[var(--accent-green-text)]" },
  waits: { Icon: Clock, tone: "text-[var(--accent-amber-text)]" },
  stops: { Icon: OctagonAlert, tone: "text-[var(--accent-red-text)]" },
} as const;

// Whether updating now is safe, said under the update offer.
export function UpdateVerdictLine({ impact }: { impact: UpdateImpact }) {
  const verdict = updateVerdict(impact);
  if (verdict === "calm") return null;
  const { Icon, tone } = VERDICT_STYLE[verdict];
  return (
    <span className={`flex min-w-0 items-start gap-1.5 text-[11px] leading-[14px] ${tone}`}>
      <Icon size={11} className="mt-px shrink-0" aria-hidden="true" />
      <span className="line-clamp-2 min-w-0">{verdictLine(impact)}</span>
    </span>
  );
}
