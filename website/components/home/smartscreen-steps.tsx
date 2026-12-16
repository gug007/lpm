import { DOWNLOAD_ENTRIES } from "@/lib/downloads";
import { SmartScreenPanel } from "./smartscreen-panel";

const RING = "outline-2 outline-offset-2 outline-amber-400";
const BUTTON = "border border-white px-3 py-1";

const INSTALLER = DOWNLOAD_ENTRIES["windows-x64"].filename;

// Simplified drawings of the two SmartScreen screens an unsigned installer
// gets. Remove them, and their line in download-note.tsx, once the Windows
// builds are signed.
export function SmartScreenSteps({ className = "" }: { className?: string }) {
  return (
    <div className={`@container ${className}`}>
      <h4 className="text-[13px] font-semibold text-gray-900 dark:text-white">
        What Windows shows the first time
      </h4>
      <ol className="mt-3 grid gap-4 @md:grid-cols-2">
        <SmartScreenPanel
          step={1}
          choose="More info"
          alt="The first screen: Windows protected your PC. It has a More info link, marked here, and a Don't run button."
          buttons={<span className={BUTTON}>Don&rsquo;t run</span>}
        >
          <p>
            SmartScreen stopped an app it doesn&rsquo;t recognize from
            starting.
          </p>
          <span
            className={`mt-2 inline-block rounded-sm px-0.5 underline underline-offset-2 ${RING}`}
          >
            More info
          </span>
        </SmartScreenPanel>
        <SmartScreenPanel
          step={2}
          choose="Run anyway"
          alt={`The second screen: Windows protected your PC. It names the app, ${INSTALLER}, and an unknown publisher, with a Run anyway button, marked here, and a Don't run button.`}
          buttons={
            <>
              <span className={`${BUTTON} rounded-sm ${RING}`}>Run anyway</span>
              <span className={`${BUTTON} ml-1`}>Don&rsquo;t run</span>
            </>
          }
        >
          <p className="break-words">App: {INSTALLER}</p>
          <p>Publisher: Unknown publisher</p>
        </SmartScreenPanel>
      </ol>
    </div>
  );
}
