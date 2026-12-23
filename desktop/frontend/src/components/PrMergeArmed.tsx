import { useState, type ReactNode } from "react";
import { Clock } from "lucide-react";
import { CancelPullRequestMerge } from "../../bridge/commands";
import { useFixLoopAt } from "../hooks/useFixLoopAt";
import { armedText } from "../prMerge";
import { usePrMergeWatch } from "../store/prMergeWatch";
import type { PrMergeWatch } from "../types";
import { BTN_SECONDARY_SM } from "./ui/buttons";

/** While lpm waits to merge once the checks pass: what it will do, and a way to
 *  stop it. `roomy` in the dialog that created the pull request, which can close
 *  meanwhile. */
export function PrMergeArmed({
  watch,
  base,
  site = "GitHub",
  projectPath,
  roomy = false,
  trailing,
}: {
  watch: PrMergeWatch;
  base: string;
  site?: string;
  projectPath: string;
  roomy?: boolean;
  trailing?: ReactNode;
}) {
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loop = useFixLoopAt(projectPath);

  const cancel = () => {
    setCancelling(true);
    setError(null);
    CancelPullRequestMerge(projectPath)
      .then(() => usePrMergeWatch.getState().forget(projectPath))
      .catch((err: unknown) => {
        setCancelling(false);
        setError(String(err).trim() || "lpm couldn't stop waiting.");
      });
  };

  return (
    <>
      <div
        role="status"
        className={`bg-[color-mix(in_srgb,var(--accent-amber)_12%,transparent)] ${roomy ? "rounded-lg px-3 py-2" : "rounded-md px-2 py-1.5"}`}
      >
        <div
          className={`flex items-center gap-1.5 font-medium text-[var(--text-primary)] ${roomy ? "text-[13px]" : "text-[11.5px]"}`}
        >
          <Clock size={roomy ? 13 : 12} style={{ color: "var(--accent-amber)" }} />
          Merging when checks pass
        </div>
        <p className={`mt-0.5 leading-snug text-[var(--text-secondary)] ${roomy ? "text-[12px]" : "text-[10.5px]"}`}>
          {armedText(watch, base, site, loop?.agent)}
          {roomy && " You can close this window."}
        </p>
      </div>
      {error && (
        <p role="alert" className={`${roomy ? "" : "mt-2 "}text-[11px] leading-snug text-[var(--accent-red)]`}>
          {error}
        </p>
      )}
      <div className={`flex flex-wrap items-center gap-x-2 gap-y-1.5 ${roomy ? "" : "mt-3"}`}>
        <button type="button" onClick={cancel} disabled={cancelling} className={BTN_SECONDARY_SM}>
          {roomy ? "Don't merge" : "Cancel"}
        </button>
        {trailing && <span className="ml-auto">{trailing}</span>}
      </div>
    </>
  );
}
