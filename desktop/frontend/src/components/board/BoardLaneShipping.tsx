import { CircleAlert, Clock, LoaderCircle, Wrench } from "lucide-react";
import type { Shipping } from "../../shipping";

const LOOK: Record<Shipping["kind"], { Icon: typeof Clock; color: string; spin?: boolean }> = {
  checks: { Icon: LoaderCircle, color: "var(--accent-amber)", spin: true },
  fixing: { Icon: Wrench, color: "var(--accent-indigo)" },
  merge: { Icon: Clock, color: "var(--accent-amber)" },
  stuck: { Icon: CircleAlert, color: "var(--accent-red)" },
};

/** Where a card on its way to merged stands, and why it's stuck if it is. */
export function BoardLaneShipping({ shipping }: { shipping: Shipping }) {
  const { Icon, color, spin } = LOOK[shipping.kind];
  return (
    <div role="status" className="flex min-w-0 basis-full items-start gap-1.5 text-[11px]">
      <Icon
        size={11}
        className={`mt-[3px] shrink-0 ${spin ? "motion-safe:animate-spin" : ""}`}
        style={{ color }}
        aria-hidden
      />
      <div className="min-w-0 flex-1 leading-snug">
        <div className="font-medium text-[var(--text-primary)]">{shipping.title}</div>
        <div className="line-clamp-3 text-[var(--text-muted)]" title={shipping.detail}>
          {shipping.detail}
        </div>
      </div>
    </div>
  );
}
