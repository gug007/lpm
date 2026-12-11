import { useEffect, useState, type ReactNode } from "react";
import {
  CancelScheduledUpdate,
  CancelUpdate,
  InstallUpdate,
  RollbackUpdate,
  ScheduledUpdate,
  ScheduleUpdate,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { fetchUpdateImpact } from "../store/updateImpact";
import {
  useUpdateInstallState,
  type ScheduledUpdate as Scheduled,
  type UpdateInstallState,
  type UpdatePhase,
} from "../store/updateInstall";
import { toast } from "../notifications/toast";
import { agentsKeepRunning } from "../busyPlaceState";
import { UpdateImpactDialog, type UpdateReview } from "./UpdateImpactDialog";

function isUpdatePhase(value: string): value is UpdatePhase {
  return value === "checking" || value === "downloading" || value === "installing";
}

const setInstall = (patch: Partial<UpdateInstallState>) => useUpdateInstallState.setState(patch);

/** An update or a rollback: either resolves only when cancelled, since a
 *  finished install restarts the app. */
type Run = () => Promise<unknown>;

async function install(run: Run) {
  setInstall({ active: true, phase: "checking", progress: -1, cancelling: false, error: "" });
  try {
    await run();
  } catch (err) {
    setInstall({ error: String(err) });
  } finally {
    setInstall({ active: false, cancelling: false });
  }
}

async function cancel() {
  setInstall({ cancelling: true });
  const stopping = await CancelUpdate().catch(() => false);
  if (!stopping) setInstall({ cancelling: false });
}

export interface UpdateInstall extends UpdateInstallState {
  request: () => void;
  /** Install the newest stable release over a newer Beta build. */
  rollback: () => void;
  cancel: () => void;
  /** Install once nothing the restart would stop is running, as `lpm update` does. */
  schedule: () => void;
  cancelScheduled: () => void;
  dismissError: () => void;
  dialogs: ReactNode;
}

/** Installing an update in place, then progress the caller shows, which can
 *  cancel until the app starts being replaced. Agents mid-task carry on through
 *  the restart in the terminal host, which a notice says; where something would
 *  stop — an agent in a terminal the host doesn't run, a background action — a
 *  review asks first and offers to wait for it. `dialogs` renders the review;
 *  mount it once beside the caller's other modals. */
export function useUpdateInstall(): UpdateInstall {
  const state = useUpdateInstallState();
  const [review, setReview] = useState<(UpdateReview & { run: Run }) | null>(null);

  useEffect(() => EventsOn("update-progress", (pct: number) => setInstall({ progress: pct })), []);
  // A paired Mac can start the install too, so its steps alone say one is
  // running, and "idle" says one this app didn't start has stopped.
  useEffect(
    () =>
      EventsOn("update-status", (status: string) => {
        if (isUpdatePhase(status)) setInstall({ active: true, phase: status });
        else if (status === "idle") setInstall({ active: false, cancelling: false });
      }),
    [],
  );
  useEffect(() => {
    const note = (scheduled: Scheduled | null) => setInstall({ scheduled: scheduled ?? null });
    ScheduledUpdate().then(note, () => {});
    return EventsOn("update-scheduled", note);
  }, []);
  // `lpm update` and the idle setting install with no caller here to tell.
  useEffect(() => EventsOn("update-error", (error: string) => setInstall({ error })), []);

  const schedule = () =>
    void ScheduleUpdate().then(
      (scheduled: Scheduled) => setInstall({ scheduled, error: "" }),
      (err: unknown) => setInstall({ error: String(err) }),
    );

  const request = (run: Run, canSchedule: boolean) => {
    fetchUpdateImpact().then(
      (impact) => {
        if (impact.stops.length > 0 || impact.waits.length > 0) {
          return setReview({ impact, canSchedule, run });
        }
        if (impact.keeps > 0) {
          toast.info(`Updating · ${agentsKeepRunning(impact.keeps)}`, {
            description: "lpm restarts once it's ready, and they carry on through it.",
          });
        }
        void install(run);
      },
      (err: unknown) => setInstall({ error: String(err) }),
    );
  };

  const dialogs: ReactNode = (
    <UpdateImpactDialog
      review={review}
      onCancel={() => setReview(null)}
      onNow={() => {
        setReview(null);
        if (review) void install(review.run);
      }}
      onWait={() => {
        setReview(null);
        schedule();
      }}
    />
  );

  return {
    ...state,
    request: () => request(InstallUpdate, true),
    rollback: () => request(RollbackUpdate, false),
    cancel: () => void cancel(),
    schedule,
    cancelScheduled: () => void CancelScheduledUpdate().catch(() => {}),
    dismissError: () => setInstall({ error: "" }),
    dialogs,
  };
}
