import { ROWS, TAB_TITLES } from "../settings-registry";
import { canWaitFor, keptLine, reviewTitle, stopDetail, type UpdateImpact } from "../updateImpact";
import { BusyAgentPlaceList } from "./BusyAgentPlaceList";
import { ConfirmDialog } from "./ui/ConfirmDialog";

const KEEP_RUNNING = ROWS["agents.keepRunning"];

export interface UpdateReview {
  impact: UpdateImpact;
  /** An update can wait for work to finish; a rollback can't. */
  canSchedule: boolean;
}

interface UpdateImpactDialogProps {
  review: UpdateReview | null;
  onCancel: () => void;
  onNow: () => void;
  onWait: () => void;
}

// What updating now would stop, and the choice to wait for it instead: asked when
// Update is pressed while something the restart can't keep is running.
export function UpdateImpactDialog({ review, onCancel, onNow, onWait }: UpdateImpactDialogProps) {
  const impact = review?.impact;
  const stops = (impact?.stops ?? []).map((stop) => ({ ...stop, key: stop.project }));
  const waits = (impact?.waits ?? []).map((w, i) => ({
    key: `${w.project}:${w.action}:${i}`,
    name: w.action,
    project: w.name,
  }));
  const wait = Boolean(review?.canSchedule && impact && canWaitFor(impact));
  const nowLabel = stops.length > 0 ? "Update anyway" : "Update now";
  return (
    <ConfirmDialog
      open={review !== null}
      title={impact ? reviewTitle(impact) : ""}
      widthClassName="w-[440px]"
      variant={wait ? "default" : "destructive"}
      confirmLabel={wait ? "Update when done" : nowLabel}
      secondaryLabel={wait ? nowLabel : undefined}
      onSecondary={wait ? onNow : undefined}
      onCancel={onCancel}
      onConfirm={wait ? onWait : onNow}
      body={
        <div className="space-y-3">
          {stops.length > 0 && (
            <div>
              <p>lpm restarts to update, and these terminals don't keep running through it:</p>
              <BusyAgentPlaceList places={stops} detail={stopDetail} />
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Agents there stop mid-task, and other programs end.{" "}
                {impact?.hosting
                  ? `They were opened before “${KEEP_RUNNING.label}” was on; new terminals keep running.`
                  : `“${KEEP_RUNNING.label}” is off in Settings › ${TAB_TITLES[KEEP_RUNNING.tab]}.`}
              </p>
            </div>
          )}
          {waits.length > 0 && (
            <div>
              <p>These actions run inside lpm, so the restart stops them:</p>
              <BusyAgentPlaceList places={waits} detail={(w) => w.project} />
            </div>
          )}
          {impact && <p className="text-xs text-[var(--text-muted)]">{keptLine(impact)}</p>}
        </div>
      }
    />
  );
}
