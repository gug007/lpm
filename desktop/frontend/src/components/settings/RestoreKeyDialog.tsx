import { useRef, useState } from "react";
import { VaultImportKey, VaultPickBackup } from "../../../bridge/commands";
import { modalInputClass } from "../../forms/styles";
import { isImeComposing } from "../../imeComposing";
import { restoreProblem, type PickedBackup, type RestoreProblem } from "../../keyBackup";
import { middleTruncate } from "../../middleTruncate";
import { toast } from "../../notifications/toast";
import { Modal } from "../ui/Modal";
import { BTN_PRIMARY, BTN_SECONDARY, TEXT_ACTION } from "../ui/buttons";
import { Spinner } from "./Spinner";

const PROBLEM = "rounded-md bg-[var(--accent-red)]/10 px-2 py-1 text-xs text-[var(--accent-red-text)]";
const NAME_CHARS = 42;

// Restores the notes key from a backup file. Stays open, with the file and the
// password in place, until the key is restored. Mounted while open, so nothing
// typed outlives it.
export function RestoreKeyDialog({ onClose, onRestored }: { onClose: () => void; onRestored: () => void }) {
  const [file, setFile] = useState<PickedBackup | null>(null);
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<RestoreProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const ready = file !== null && password !== "" && !busy;

  const pick = async () => {
    try {
      const picked = await VaultPickBackup();
      if (!picked) return;
      setFile(picked);
      setProblem(null);
      passwordRef.current?.focus();
    } catch (err) {
      setProblem({ about: "file", text: `Couldn't choose a file: ${err}` });
    }
  };

  const restore = async () => {
    if (!ready) return;
    setBusy(true);
    setProblem(null);
    try {
      const failed = restoreProblem(await VaultImportKey(file.path, password));
      if (!failed) {
        toast.success("Encryption key restored");
        onRestored();
        return;
      }
      setProblem(failed);
      if (failed.about === "password") passwordRef.current?.focus();
    } catch (err) {
      setProblem({ about: "key", text: `Couldn't restore the key: ${err}` });
    }
    setBusy(false);
  };

  const saying = (about: RestoreProblem["about"]) =>
    problem?.about === about && (
      <p id={`restore-key-${about}`} role="alert" className={PROBLEM}>
        {problem.text}
      </p>
    );

  return (
    <Modal
      open
      // A restore under way would finish unseen.
      onClose={() => !busy && onClose()}
      zIndexClassName="z-[60]"
      contentClassName="w-[420px] rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-6 shadow-xl"
    >
      <h3 className="text-base font-semibold text-[var(--text-primary)]">Restore your encryption key</h3>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        Enter the password you chose when you created this backup.
      </p>

      <div className="mt-4 flex flex-col gap-3">
        <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2">
          <span
            title={file?.name}
            className={`min-w-0 flex-1 truncate text-xs ${file ? "font-mono text-[var(--text-secondary)]" : "text-[var(--text-muted)]"}`}
          >
            {file ? middleTruncate(file.name, NAME_CHARS) : "No backup file chosen"}
          </span>
          <button
            type="button"
            autoFocus
            onClick={() => void pick()}
            disabled={busy}
            aria-label={file ? "Change the backup file" : undefined}
            className={TEXT_ACTION}
          >
            {file ? "Change…" : "Choose file…"}
          </button>
        </div>
        {saying("file")}

        <label className="flex flex-col gap-1 text-xs">
          <span className="text-[var(--text-secondary)]">Password</span>
          <input
            ref={passwordRef}
            type="password"
            value={password}
            readOnly={busy}
            aria-invalid={problem?.about === "password"}
            aria-describedby={problem?.about === "password" ? "restore-key-password" : undefined}
            onChange={(e) => {
              setPassword(e.target.value);
              if (problem?.about === "password") setProblem(null);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || isImeComposing(e)) return;
              e.preventDefault();
              void restore();
            }}
            className={modalInputClass}
          />
        </label>
        {saying("password")}
        {saying("key")}
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} disabled={busy} className={BTN_SECONDARY}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void restore()}
          disabled={!ready}
          aria-label={busy ? "Restoring" : undefined}
          className={BTN_PRIMARY}
        >
          {busy ? <Spinner /> : "Restore"}
        </button>
      </div>
    </Modal>
  );
}
