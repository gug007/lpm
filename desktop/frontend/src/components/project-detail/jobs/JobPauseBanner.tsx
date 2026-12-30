import { Pause } from "lucide-react";
import { pausedUntil, type PausedComputer } from "../../../jobsPause";
import { JobBanner } from "./JobBanner";
import { BANNER_BUTTON } from "./jobBannerButton";

interface JobPauseBannerProps {
  pause: PausedComputer;
  // The computer it's about, when not every one is paused: "Studio".
  on?: string;
  onResume: () => void;
}

// Over the list while nothing starts by itself, and until when that is.
export function JobPauseBanner({ pause, on, onResume }: JobPauseBannerProps) {
  const until = pausedUntil(pause);
  return (
    <JobBanner
      className="mb-3"
      icon={<Pause size={11} fill="currentColor" strokeWidth={0} />}
      title={`Automations${on ? ` on ${on}` : ""} are paused${until && ` ${until}`}.`}
      actions={
        <button type="button" onClick={onResume} className={BANNER_BUTTON}>
          Resume
        </button>
      }
    >
      Nothing starts by itself{until ? "" : " until you resume them"}. Run now still works.
    </JobBanner>
  );
}
