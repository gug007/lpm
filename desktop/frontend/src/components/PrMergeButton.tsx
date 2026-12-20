import { Clock, LoaderCircle } from "lucide-react";
import type { PrMergeAction } from "../hooks/usePrMergeAction";
import { MERGE_METHOD_LABEL } from "../prMerge";
import { PrMergeSplitButton } from "./PrMergeSplitButton";

/** The merge button for `action`: waits for running checks, merges, or bypasses
 *  the rules for someone GitHub allows to. */
export function PrMergeButton({ action }: { action: PrMergeAction }) {
  const { status, mode, method, busy, choosing, setChoosing } = action;
  const label =
    mode === "wait" ? "Merge when checks pass" : mode === "bypass" ? "Bypass rules and merge" : MERGE_METHOD_LABEL[method];
  return (
    <PrMergeSplitButton
      tone={mode === "bypass" ? "bypass" : "merge"}
      disabled={!mode || busy}
      onClick={action.run}
      menu={
        action.hasMenu
          ? {
              open: choosing,
              disabled: busy || (!mode && !status.bypass),
              onToggle: () => setChoosing(!choosing),
            }
          : undefined
      }
    >
      {busy ? <LoaderCircle size={12} className="animate-spin" /> : mode === "wait" && <Clock size={12} />}
      {busy && mode !== "wait" ? "Merging" : label}
    </PrMergeSplitButton>
  );
}
