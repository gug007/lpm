import { useEffect, useState } from "react";
import { modalInputClass } from "../../forms/styles";
import { isImeComposing } from "../../imeComposing";
import { Modal } from "../ui/Modal";

// Asks for the password that will protect a backup file, typed twice: a typo
// would lock its owner out of it.
export function PassphraseModal({
  open,
  body,
  onCancel,
  onSubmit,
}: {
  open: boolean;
  body: string;
  onCancel: () => void;
  onSubmit: (passphrase: string) => void;
}) {
  const [pass, setPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPass("");
      setConfirmPass("");
      setError(null);
    }
  }, [open]);

  const submit = () => {
    if (pass.length < 8) {
      setError("The password must be at least 8 characters.");
      return;
    }
    if (pass !== confirmPass) {
      setError("The passwords don't match.");
      return;
    }
    onSubmit(pass);
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      zIndexClassName="z-[60]"
      contentClassName="w-[420px] rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-6 shadow-xl"
    >
      <h3 className="text-base font-semibold text-[var(--text-primary)]">Back up your encryption key</h3>
      <p className="mt-1 text-xs text-[var(--text-muted)]">{body}</p>

      <div className="mt-4 flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-[var(--text-secondary)]">Password</span>
          <input
            type="password"
            value={pass}
            onChange={(e) => {
              setPass(e.target.value);
              setError(null);
            }}
            autoFocus
            className={modalInputClass}
            placeholder="At least 8 characters"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-[var(--text-secondary)]">Confirm password</span>
          <input
            type="password"
            value={confirmPass}
            onChange={(e) => {
              setConfirmPass(e.target.value);
              setError(null);
            }}
            className={modalInputClass}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || isImeComposing(e)) return;
              // Closing hands focus back to the button that opened it, which this
              // same Enter would press again.
              e.preventDefault();
              submit();
            }}
          />
        </label>
        {error && (
          <p role="alert" className="rounded-md bg-[var(--accent-red)]/10 px-2 py-1 text-xs text-[var(--accent-red-text)]">{error}</p>
        )}
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <button
          onClick={onCancel}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        >
          Cancel
        </button>
        <button
          onClick={submit}
          className="rounded-md bg-[var(--text-primary)] px-3 py-1.5 text-xs text-[var(--bg-primary)]"
        >
          Back up
        </button>
      </div>
    </Modal>
  );
}
