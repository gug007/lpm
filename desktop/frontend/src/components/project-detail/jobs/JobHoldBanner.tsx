import { useState } from "react";
import { Clock } from "lucide-react";
import { holdSinceText, type JobCopyHold } from "../../../jobHolds";
import { useAppStore } from "../../../store/app";
import { displayNameForProjectName } from "../../ProjectNameDisplay";
import { BTN_SECONDARY } from "../../ui/buttons";
import { JobBanner } from "./JobBanner";
import { DeleteCopyDialog } from "../../DeleteCopyDialog";

interface JobHoldBannerProps {
  hold: JobCopyHold;
  onOpenCopy: (project: string) => void;
}

// Why an automation that works in a copy has stopped: the last run's copy is
// still there. Next to it, the ways to look that copy over and to let it go.
export function JobHoldBanner({ hold, onOpenCopy }: JobHoldBannerProps) {
  const copy = useAppStore((s) => s.projects.find((p) => p.name === hold.copy));
  const name = useAppStore((s) => (copy ? displayNameForProjectName(copy.name, s.projects) : hold.copyName));
  const removing = useAppStore((s) => s.removingNames.has(hold.copy));
  const [asking, setAsking] = useState(false);

  return (
    <>
      <JobBanner
        className="mb-3"
        icon={<Clock size={14} className="text-[var(--accent-amber-text)]" />}
        title={`${holdSinceText(hold.since)}.`}
        actions={
          copy && (
            <>
              <button
                type="button"
                disabled={removing}
                onClick={() => onOpenCopy(copy.name)}
                className={BTN_SECONDARY}
              >
                Open copy
              </button>
              <button type="button" disabled={removing} onClick={() => setAsking(true)} className={BTN_SECONDARY}>
                {removing ? "Removing…" : "Remove copy…"}
              </button>
            </>
          )
        }
      >
        {removing
          ? `It runs again once ${name}, the last run's copy, is gone.`
          : `It runs again once you remove ${name}, the last run's copy.`}
      </JobBanner>
      {asking && copy && <DeleteCopyDialog copy={copy} label={name} onClose={() => setAsking(false)} />}
    </>
  );
}
