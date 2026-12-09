import { useState } from "react";
import {
  ChromeImportPick as PickFile,
  ChromeImportSave,
  ChromePasswordSettings,
} from "../../../bridge/commands";
import {
  importKey,
  suggestedImport,
  type ChromeImportFile,
  type ImportRule,
} from "../../sites";
import { toast } from "../../notifications/toast";
import { trashName } from "../../platform";
import { plural } from "../../projectArchive";
import { ruleChoices, type SignInChoice } from "../../signInChoices";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { Modal } from "../ui/Modal";
import { SignInSegmented } from "../SignInSegmented";
import { ChromeImportPick } from "./ChromeImportPick";
import { ChromeImportStart } from "./ChromeImportStart";
import { peerRawName } from "../../peer/markers";

// Import from Chrome: the file Chrome's Password Manager exports, the logins
// the project needs ticked in it (the ones it likely needs already are), then
// the file deleted. lpm never reads
// Chrome's passwords on its own, and this page never sees one.
export function ChromeImportDialog({
  project,
  touchId,
  onClose,
}: {
  project: string;
  touchId: boolean;
  onClose: () => void;
}) {
  const name = peerRawName(project);
  const [file, setFile] = useState<ChromeImportFile | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [rule, setRule] = useState<ImportRule>("ask");
  const [deleteFile, setDeleteFile] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const openChrome = () => {
    ChromePasswordSettings().catch((err) =>
      toast.error("Couldn't open Chrome", { description: String(err) }),
    );
  };

  const choose = async () => {
    setBusy(true);
    setError("");
    try {
      const read = await PickFile(project);
      if (read) {
        setFile(read);
        setPicked(
          new Set(read.rows.filter(suggestedImport).map((r) => importKey(r))),
        );
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    if (file && !busy) {
      toast.info(`“${file.name}” is still on this computer`, {
        description:
          "Delete it when you’re done: it holds every password in plain text.",
      });
    }
    onClose();
  };

  const save = async () => {
    if (!file || picked.size === 0) return;
    setBusy(true);
    const picks = file.rows
      .filter((r) => picked.has(importKey(r)))
      .map(({ site, username }) => ({ site, username }));
    try {
      const saved = await ChromeImportSave(
        project,
        file.token,
        picks,
        rule,
        deleteFile,
      );
      toast.success(`Imported ${plural(saved, "login")} from Chrome`, {
        description: deleteFile ? `lpm deleted “${file.name}”.` : undefined,
      });
      onClose();
    } catch (err) {
      toast.error("Couldn't import the logins", { description: String(err) });
      setBusy(false);
    }
  };

  const rules: SignInChoice<ImportRule>[] = ruleChoices(touchId);
  const tickedRows = file?.rows.filter((r) => picked.has(importKey(r))) ?? [];
  const sensitive = tickedRows.some((r) => r.sensitive);
  const updates = tickedRows.some((r) => r.saved);
  const suggested = file?.rows.filter(suggestedImport).length ?? 0;

  return (
    <Modal
      open
      onClose={close}
      contentClassName="flex max-h-[calc(100vh-6rem)] w-[480px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
    >
      <div className="shrink-0 px-5 pb-3 pt-5">
        <h3 className="text-base font-semibold text-[var(--text-primary)]">
          {file
            ? `Pick the logins ${name}'s agents need`
            : "Import logins from Chrome"}
        </h3>
        <p className="mt-1 text-[12px] leading-snug text-[var(--text-muted)]">
          {file
            ? `${plural(file.rows.length, "website login")} in “${file.name}”. ${
                suggested
                  ? `lpm ticked the ${suggested === 1 ? "one" : suggested} that ${name} keeps or its agents use. `
                  : ""
              }Agents never see them: lpm types them into the site.`
            : "lpm never reads Chrome’s passwords on its own: only the file you export and choose here."}
        </p>
      </div>
      <div className="flex min-h-0 flex-col gap-3.5 overflow-y-auto px-5 pb-4">
        {file ? (
          <>
            <ChromeImportPick
              rows={file.rows}
              picked={picked}
              onChange={setPicked}
              disabled={busy}
            />
            <SignInSegmented
              legend="When an agent needs them"
              value={rule}
              choices={rules}
              onChange={setRule}
              disabled={busy}
              detail={
                (sensitive || updates) && (
                  <p className="order-last text-[11.5px] leading-snug text-[var(--text-muted)]">
                    {sensitive &&
                      (touchId
                        ? "Email, banking and accounts like them get “Ask with Touch ID”. "
                        : rule === "always"
                          ? "Email, banking and accounts like them still ask each time. "
                          : "")}
                    {updates &&
                      `Logins ${name} already keeps get the new password and keep their rule and code.`}
                  </p>
                )
              }
            />
            <label
              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-[12px] text-[var(--text-secondary)] ${
                deleteFile
                  ? "border-[var(--border)]"
                  : "border-[var(--accent-amber)]/35 bg-[var(--accent-amber)]/[0.06]"
              }`}
            >
              <input
                type="checkbox"
                className="mt-0.5 accent-[var(--accent-blue)]"
                checked={deleteFile}
                onChange={(e) => setDeleteFile(e.target.checked)}
                disabled={busy}
              />
              <span className="flex flex-col">
                <span>Delete “{file.name}” afterwards</span>
                <span className="text-[11.5px] text-[var(--text-muted)]">
                  Deleted for good, not moved to the {trashName()}: it holds
                  every password in plain text.
                </span>
              </span>
            </label>
          </>
        ) : (
          <ChromeImportStart
            busy={busy}
            error={error}
            onOpenChrome={openChrome}
            onChoose={() => void choose()}
          />
        )}
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        <button type="button" className={BTN_QUIET} onClick={close}>
          Cancel
        </button>
        {file && (
          <button
            type="button"
            className={BTN_PRIMARY}
            disabled={busy || picked.size === 0}
            onClick={() => void save()}
          >
            {busy
              ? "Importing…"
              : picked.size
                ? `Import ${plural(picked.size, "login")}`
                : "Import"}
          </button>
        )}
      </div>
    </Modal>
  );
}
