import { Pause } from "lucide-react";
import { JobBanner } from "./JobBanner";
import { BANNER_BUTTON } from "./jobBannerButton";

interface JobOffBannerProps {
  onTurnOn: () => void;
}

// Why an automation that's off has nothing new, next to the way back on.
export function JobOffBanner({ onTurnOn }: JobOffBannerProps) {
  return (
    <JobBanner
      className="mb-3"
      icon={<Pause size={11} fill="currentColor" strokeWidth={0} />}
      title="This automation is off."
      actions={
        <button type="button" onClick={onTurnOn} className={BANNER_BUTTON}>
          Turn on
        </button>
      }
    >
      It won't run until you turn it on.
    </JobBanner>
  );
}
