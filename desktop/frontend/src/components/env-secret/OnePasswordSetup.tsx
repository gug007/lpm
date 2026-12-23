import { BrowserOpenURL } from "../../../bridge/runtime";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { HELPER_TEXT } from "../ui/fields";

const GUIDE = "https://developer.1password.com/docs/cli/get-started";

/** Shown until the project's computer has 1Password's command line tool. */
export function OnePasswordSetup({ onAgain }: { onAgain: () => void }) {
  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="text-[12px] font-medium text-[var(--text-primary)]">Set up 1Password</div>
      <p className={HELPER_TEXT}>
        lpm reads secrets with 1Password’s own command line tool. Install it, then turn on “Integrate with 1Password
        CLI” in 1Password › Settings › Developer.
      </p>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => BrowserOpenURL(GUIDE)} className={BTN_SECONDARY_SM}>
          How to install
        </button>
        <button type="button" onClick={onAgain} className={BTN_SECONDARY_SM}>
          Check again
        </button>
      </div>
    </div>
  );
}
