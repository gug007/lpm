import { count } from "../../count";
import { useServiceLogs } from "../../store/serviceLogs";
import { Tooltip } from "../ui/Tooltip";
import { ServiceErrorCount } from "./ServiceErrorCount";

/** How many errors a service has logged since it started, on its tab. A click
 *  shows just those errors. */
export function ServiceErrorBadge({ sessionKey, onShow }: { sessionKey: string; onShow: () => void }) {
  const errors = useServiceLogs((s) => s.counts[sessionKey]?.errors ?? 0);
  if (errors === 0) return null;
  return (
    <Tooltip content={`${count(errors, "error", "errors")} logged. Click to show them.`} side="bottom">
      <span
        role="button"
        aria-label={`Show ${errors} errors`}
        onClick={(e) => {
          e.stopPropagation();
          onShow();
        }}
      >
        <ServiceErrorCount errors={errors} className="transition-colors hover:bg-[var(--accent-red)]/25" />
      </span>
    </Tooltip>
  );
}
