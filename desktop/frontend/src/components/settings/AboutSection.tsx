import { useEffect, useState } from "react";
import { toast } from "../../notifications/toast";
import { GetVersion, UninstallApp } from "../../../bridge/commands";
import { isMac } from "../../platform";
import { openReleasePage } from "../../releasePage";
import { rowProps } from "../../settings-registry";
import { SettingsRow } from "../SettingsRow";
import { SettingsSection } from "../SettingsSection";
import { BTN_SECONDARY } from "../ui/buttons";
import { RemoveAppDialog } from "./RemoveAppDialog";
import { RemovingOverlay } from "./RemovingOverlay";
import { UpdatesSection } from "./UpdatesSection";

// This machine's lpm: its updates and removing it.
export function AboutSection() {
  const [version, setVersion] = useState("");
  const [showRemoveApp, setShowRemoveApp] = useState(false);
  const [removingApp, setRemovingApp] = useState(false);

  useEffect(() => {
    GetVersion().then(setVersion);
  }, []);

  const handleRemoveApp = async (removeData: boolean) => {
    setShowRemoveApp(false);
    setRemovingApp(true);
    try {
      await UninstallApp(removeData);
      // The app quits itself once removal is scheduled; the overlay stays up.
    } catch (err) {
      setRemovingApp(false);
      // Off macOS the app stays installed, so the backend always answers with
      // where to finish rather than quitting.
      if (isMac) toast.error(String(err));
      else toast.info(String(err), { duration: 15_000 });
    }
  };

  return (
    <>
      {removingApp && <RemovingOverlay />}

      <UpdatesSection version={version} />

      {version && (
        <SettingsSection title="About">
          <SettingsRow {...rowProps("general.version")}>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-[var(--text-secondary)]">{version}</span>
              {version !== "dev" && (
                <button onClick={() => openReleasePage(version)} className={BTN_SECONDARY}>
                  Release notes
                </button>
              )}
            </div>
          </SettingsRow>
        </SettingsSection>
      )}

      <SettingsSection title="Uninstall">
        <SettingsRow {...rowProps("general.removeApp")}>
          <button
            onClick={() => setShowRemoveApp(true)}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--accent-red)] transition-colors hover:bg-[var(--bg-active)]"
          >
            Remove
          </button>
        </SettingsRow>
      </SettingsSection>

      {showRemoveApp && (
        <RemoveAppDialog onCancel={() => setShowRemoveApp(false)} onConfirm={(removeData) => void handleRemoveApp(removeData)} />
      )}
    </>
  );
}
