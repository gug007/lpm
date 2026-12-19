import { ExternalLink, LoaderCircle } from "lucide-react";
import { useEffect } from "react";
import { openReleasePage, UPDATES_INSTALL_IN_APP } from "../../releasePage";
import { keepReport } from "../../support/supportReportKept";
import { BTN_PRIMARY } from "../ui/buttons";
import { useUpdateInstall } from "../useUpdateInstall";

const BUTTON = `${BTN_PRIMARY} inline-flex items-center gap-1.5`;

// Installs the lpm that has the fix, as the sidebar's update does, and says how
// far along it is. Where lpm doesn't replace itself, it opens the download.
// The report is kept once lpm starts replacing itself, for after the restart.
export function SupportUpdateButton({ version, report }: { version: string; report: string }) {
  const update = useUpdateInstall();
  const installing = update.active && update.phase === "installing";

  useEffect(() => {
    if (installing) keepReport(report);
  }, [installing, report]);

  if (!UPDATES_INSTALL_IN_APP) {
    return (
      <button type="button" onClick={() => openReleasePage(version)} className={BUTTON}>
        Download lpm {version}
        <ExternalLink size={12} aria-hidden="true" />
      </button>
    );
  }
  const label = update.cancelling
    ? "Cancelling…"
    : installing
      ? "Installing · lpm restarts"
      : update.active
        ? `Downloading ${version}${update.progress >= 0 ? ` · ${update.progress}%` : ""}`
        : "Update and restart";
  return (
    <>
      <button type="button" disabled={update.active} onClick={update.request} className={BUTTON}>
        {update.active && <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />}
        {label}
      </button>
      {update.dialogs}
    </>
  );
}
