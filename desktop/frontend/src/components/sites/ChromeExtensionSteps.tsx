import { fileManagerName } from "../../platform";
import { shortPath } from "../../toolkit";
import { revealInFinder } from "../files/fileActions";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { CARD_CLASS } from "../ui/fields";
import { CopyTextButton } from "./CopyTextButton";
import { SetupStep } from "./SetupStep";

const EXTENSIONS = "chrome://extensions";
const CODE =
  "select-text break-all font-mono text-[11.5px] text-[var(--text-secondary)]";

// Loading the lpm extension into the person's own Chrome, a step at a time.
// lpm can't open chrome:// pages or pick the folder for them, and Chrome's
// folder picker hides .lpm.
export function ChromeExtensionSteps({
  folder,
  elsewhere,
}: {
  folder: string;
  /** The project is on a paired computer, and so are its Chrome and the folder. */
  elsewhere: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {elsewhere && (
        <p className="text-[12px] text-[var(--text-muted)]">
          Do this on the computer the project is on: its Chrome and this folder
          are there.
        </p>
      )}
      <ol
        aria-label="Set up the extension"
        className={`${CARD_CLASS} flex flex-col`}
      >
        <SetupStep
          number={1}
          actions={<CopyTextButton label="Copy address" text={EXTENSIONS} />}
        >
          Open <span className={CODE}>{EXTENSIONS}</span> in Chrome
        </SetupStep>
        <SetupStep number={2}>
          Turn on Developer mode, then choose Load unpacked
        </SetupStep>
        <SetupStep
          number={3}
          actions={
            <>
              <CopyTextButton label="Copy path" text={folder} />
              {!elsewhere && (
                <button
                  type="button"
                  className={BTN_SECONDARY_SM}
                  onClick={() => void revealInFinder(folder)}
                >
                  {`Show in ${fileManagerName()}`}
                </button>
              )}
            </>
          }
        >
          Pick this folder:{" "}
          <span title={folder} className={CODE}>
            {shortPath(folder)}
          </span>
        </SetupStep>
      </ol>
    </div>
  );
}
