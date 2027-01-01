import { useCallback, useEffect, useState } from "react";
import { ExportConfig, ImportConfig, PreviewImport, VaultBackedUpAt, VaultExportKey } from "../../../bridge/commands";
import type { main } from "../../../bridge/models";
import { EXPORT_LEAVES_OUT, exportExtras, exportLeftOut } from "../../configExport";
import type { ImportPreview } from "../../configImport";
import { MACHINE } from "../../machineWords";
import { toast } from "../../notifications/toast";
import { rowProps } from "../../settings-registry";
import { saveSettings, useSettingsStore } from "../../store/settings";
import { SettingsRow } from "../SettingsRow";
import { SettingsSection } from "../SettingsSection";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";
import { ExportExtraBoxes } from "./ExportExtraBoxes";
import { ImportConfigDialog } from "./ImportConfigDialog";
import { ImportReportModal } from "./ImportReportModal";
import { KeyBackupNote } from "./KeyBackupNote";
import { PassphraseModal } from "./PassphraseModal";
import { RestoreKeyDialog } from "./RestoreKeyDialog";
import { Spinner } from "./Spinner";

// Long enough to read the list before the old computer is put away.
const EXPORTED_MS = 20_000;

export function BackupPane() {
  const [exporting, setExporting] = useState(false);
  const extras = exportExtras(useSettingsStore((s) => s.exportIncludes));
  const [importing, setImporting] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [showVaultExport, setShowVaultExport] = useState(false);
  const [showVaultImport, setShowVaultImport] = useState(false);
  const [importReport, setImportReport] = useState<main.ImportReport | null>(null);

  const [backedUpAt, setBackedUpAt] = useState<number | null>();

  // No answer reads as no backup, so the warning stays.
  const readBackup = useCallback(() => {
    VaultBackedUpAt().then(
      (at) => setBackedUpAt(at),
      () => setBackedUpAt(null),
    );
  }, []);
  useEffect(readBackup, [readBackup]);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const path = await ExportConfig(Object.fromEntries(extras.map((extra) => [extra, true])));
      if (path) toast.success(`Exported to ${path}`, { description: exportLeftOut(extras), duration: EXPORTED_MS });
    } catch (err) {
      toast.error(`Export failed: ${err}`);
    } finally {
      setExporting(false);
    }
  };

  const whileImporting = async (step: () => Promise<void>) => {
    if (importing) return;
    setImporting(true);
    try {
      await step();
    } catch (err) {
      toast.error(`Import failed: ${err}`);
    } finally {
      setImporting(false);
    }
  };

  const pickImport = () => whileImporting(async () => setImportPreview(await PreviewImport()));

  const runImport = (path: string, replace: string[]) => {
    setImportPreview(null);
    return whileImporting(async () => setImportReport(await ImportConfig(path, replace)));
  };

  const handleVaultExport = async (passphrase: string) => {
    setShowVaultExport(false);
    try {
      const path = await VaultExportKey(passphrase);
      if (path) toast.success(`Vault key exported to ${path}`);
      readBackup();
    } catch (err) {
      toast.error(`Vault export failed: ${err}`);
    }
  };

  return (
    <>
      <SettingsSection title="Projects and settings">
        <SettingsRow
          {...rowProps("backup.export")}
          below={
            <>
              <ExportExtraBoxes
                on={extras}
                disabled={exporting}
                onChange={(on) => void saveSettings({ exportIncludes: on }).catch((err) => toast.error(String(err)))}
              />
              <p className="text-[11px] text-[var(--text-muted)]">{EXPORT_LEAVES_OUT}</p>
            </>
          }
        >
          <button onClick={handleExport} disabled={exporting} className={BTN_SECONDARY}>
            {exporting ? <Spinner /> : "Export…"}
          </button>
        </SettingsRow>
        <SettingsRow {...rowProps("backup.import")}>
          <button onClick={() => void pickImport()} disabled={importing} className={BTN_SECONDARY}>
            {importing ? <Spinner /> : "Import…"}
          </button>
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Notes encryption key">
        <KeyBackupNote backedUpAt={backedUpAt} />
        <SettingsRow {...rowProps("backup.vaultExport")}>
          <button onClick={() => setShowVaultExport(true)} className={backedUpAt ? BTN_SECONDARY : BTN_PRIMARY}>
            {backedUpAt ? "Back up again…" : "Back up…"}
          </button>
        </SettingsRow>
        <SettingsRow {...rowProps("backup.vaultImport")}>
          <button onClick={() => setShowVaultImport(true)} className={BTN_SECONDARY}>
            Restore…
          </button>
        </SettingsRow>
      </SettingsSection>

      {importPreview && (
        <ImportConfigDialog
          preview={importPreview}
          onCancel={() => setImportPreview(null)}
          onConfirm={(replace) => void runImport(importPreview.path, replace)}
        />
      )}

      <ImportReportModal report={importReport} onClose={() => setImportReport(null)} />

      <PassphraseModal
        open={showVaultExport}
        body={`Choose a password to protect the backup file. You'll need this password later to restore your key on ${MACHINE.anotherMachine} — write it down or save it in a password manager. Anyone who has both the file and this password can read your notes.`}
        onCancel={() => setShowVaultExport(false)}
        onSubmit={handleVaultExport}
      />

      {showVaultImport && (
        <RestoreKeyDialog
          onClose={() => setShowVaultImport(false)}
          onRestored={() => {
            setShowVaultImport(false);
            readBackup();
          }}
        />
      )}
    </>
  );
}
