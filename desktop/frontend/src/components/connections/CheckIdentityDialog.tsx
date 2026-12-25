import { useEffect } from "react";
import { modalErrorTextClass } from "../../forms/styles";
import { MACHINE as M } from "../../machineWords";
import { sshAccount, type SshTarget } from "../../peer/sshTarget";
import { useSshAddress } from "../../peer/useSshAddress";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { HostIdentityWarning } from "./HostIdentityWarning";
import { ServerDialog } from "./ServerDialog";
import { ServerSetupQuestion } from "./ServerSetupQuestion";

// A paired server this computer has no SSH identity saved for, as after its old
// one was removed: show the one it answers with, and connect once it's trusted.
export function CheckIdentityDialog({
  slug,
  name,
  target,
  onClose,
  onSaved,
}: {
  slug: string;
  name: string;
  target: SshTarget;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { busy, need, identity, error, start, answer } = useSshAddress(slug, onSaved);

  useEffect(() => {
    void start(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ServerDialog title={`Check the identity of ${name}`} onClose={onClose}>
      <div aria-live="polite" className="mt-2">
        {busy && <p className="text-xs text-[var(--text-muted)]">Connecting to {target.host}…</p>}
        {error && (
          <p
            className={`select-text whitespace-pre-line leading-relaxed [overflow-wrap:anywhere] ${modalErrorTextClass}`}
          >
            {error}
          </p>
        )}
        {identity?.kind === "changed" && <HostIdentityWarning name={name} command={identity.command} />}
      </div>
      {need ? (
        <ServerSetupQuestion
          need={need}
          host={target.host}
          account={sshAccount(target)}
          trustTitle={`${M.ThisMachine} has no identity saved for ${name}`}
          onAnswer={(answers) => void answer(answers)}
          onCancel={onClose}
        />
      ) : (
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_QUIET}>
            Cancel
          </button>
          {!busy && (
            <button type="button" onClick={() => void start(target)} className={BTN_PRIMARY}>
              Try again
            </button>
          )}
        </div>
      )}
    </ServerDialog>
  );
}
