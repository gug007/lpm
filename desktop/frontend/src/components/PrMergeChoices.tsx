import type { PrMergeAction } from "../hooks/usePrMergeAction";
import { checksSummary } from "../prChecks";
import { baseName } from "../prMerge";
import type { PullRequestMergeInfo } from "../types";
import { PrMergeMenu } from "./PrMergeMenu";

/** What the merge button's arrow opens, while it's open. */
export function PrMergeChoices({ info, action }: { info: PullRequestMergeInfo; action: PrMergeAction }) {
  if (!action.choosing) return null;
  return (
    <PrMergeMenu
      status={action.status}
      mode={action.mode}
      method={action.method}
      methods={action.methods}
      running={checksSummary(info)?.pending ?? 0}
      base={baseName(info)}
      onMode={action.chooseMode}
      onMethod={action.chooseMethod}
    />
  );
}
