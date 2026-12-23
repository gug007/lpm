import { useState } from "react";
import { SaveEnvSecret } from "../../../bridge/commands";
import { envSecret, keychainLabel } from "../../envSecret";
import type { Platform } from "../../platform";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { FIELD_CLASS, HELPER_TEXT } from "../ui/fields";

interface KeychainValueFormProps {
  projectName: string;
  keychain: Platform;
  // Where the value goes in the keychain.
  reference: string;
  nameless: boolean;
  // The plain value written now, which moves over.
  initial: string;
  replaces: boolean;
  onSaved: (reference: string) => void;
  onCancel: () => void;
}

export function KeychainValueForm({
  projectName,
  keychain,
  reference,
  nameless,
  initial,
  replaces,
  onSaved,
  onCancel,
}: KeychainValueFormProps) {
  const [secret, setSecret] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    if (!secret.trim() || saving || nameless) return;
    setSaving(true);
    setError("");
    try {
      await SaveEnvSecret(projectName, reference, secret);
      onSaved(reference);
    } catch (err) {
      setError(String(err));
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="text-[12px] font-medium text-[var(--text-primary)]">{keychainLabel(keychain, projectName)}</div>
      {nameless ? (
        <p className={HELPER_TEXT}>Name the variable first.</p>
      ) : (
        <>
          <input
            type="password"
            autoFocus
            autoComplete="off"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              e.stopPropagation();
              void save();
            }}
            placeholder="Value"
            aria-label="Secret value"
            className={`${FIELD_CLASS} px-2.5 py-1.5`}
          />
          <p className={HELPER_TEXT}>
            {replaces
              ? `Replaces the one kept as ${envSecret(reference)?.place}, everywhere it’s used.`
              : `Kept as ${envSecret(reference)?.place}. The config holds only that name.`}
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="text-[12px] leading-snug text-[var(--accent-red-text)]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={onCancel} className={BTN_QUIET}>
          Cancel
        </button>
        {!nameless && (
          <button type="button" onClick={save} disabled={!secret.trim() || saving} className={BTN_PRIMARY}>
            {saving ? "Saving…" : "Save"}
          </button>
        )}
      </div>
    </div>
  );
}
