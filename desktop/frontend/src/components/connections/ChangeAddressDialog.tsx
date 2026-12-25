import { useEffect, useRef, useState, type FormEvent } from "react";
import { modalErrorTextClass, modalInputClass, modalInputDefaults } from "../../forms/styles";
import { MACHINE as M } from "../../machineWords";
import { formatSshTarget, parseSshTarget, sshAccount, SSH_TARGET_HINT, type SshTarget } from "../../peer/sshTarget";
import { useSshAddress } from "../../peer/useSshAddress";
import { BTN_PRIMARY, BTN_QUIET, BTN_SECONDARY } from "../ui/buttons";
import { HostIdentityWarning } from "./HostIdentityWarning";
import { ServerDialog } from "./ServerDialog";
import { ServerSetupQuestion } from "./ServerSetupQuestion";

// A server that moved: the same text as adding one, filled in with where it is
// now. The new address replaces the old one only once it worked.
export function ChangeAddressDialog({
  slug,
  name,
  current,
  paused,
  onClose,
  onSaved,
}: {
  slug: string;
  name: string;
  current: SshTarget;
  // It stays paused at its new address.
  paused: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const before = formatSshTarget(current);
  const [value, setValue] = useState(before);
  const input = useRef<HTMLInputElement>(null);
  const { busy, need, identity, error, silent, start, answer, save, cancel } = useSshAddress(slug, onSaved);

  useEffect(() => input.current?.select(), []);

  const target = parseSshTarget(value);
  const unchanged = value.trim() === before;
  const unreadable = !target && value.trim() !== "";
  const failed = !!error || !!identity || !!silent;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (target && !unchanged && !busy) void start(target);
  };

  return (
    <ServerDialog title={`Change address of ${name}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
          Type what you'd type after ssh. Its name, projects and pairing stay.
        </p>
        <input
          {...modalInputDefaults}
          ref={input}
          autoFocus
          aria-label="Address"
          value={value}
          disabled={busy || !!need}
          placeholder="user@server"
          onChange={(e) => {
            setValue(e.target.value);
            cancel();
          }}
          className={`mt-3 ${modalInputClass}`}
        />
        <div aria-live="polite">
          {unreadable && <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">{SSH_TARGET_HINT}</p>}
          {error && (
            <p
              className={`mt-2 select-text whitespace-pre-line leading-relaxed [overflow-wrap:anywhere] ${modalErrorTextClass}`}
            >
              {error}
            </p>
          )}
          {identity?.kind === "changed" && target && (
            <div className="mt-2">
              <p className={`[overflow-wrap:anywhere] ${modalErrorTextClass}`}>
                {target.host}'s identity isn't the one {M.thisMachine} saved for it.
              </p>
              <HostIdentityWarning name={target.host} command={identity.command} />
            </div>
          )}
          {silent && (
            <p className={`mt-2 leading-relaxed [overflow-wrap:anywhere] ${modalErrorTextClass}`}>
              SSH works at {silent.host}, but no lpm answered there. Use it only if this is {name}.
            </p>
          )}
          {failed && (
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-secondary)] [overflow-wrap:anywhere]">
              Nothing changed: {name} still uses {before}.
            </p>
          )}
        </div>
        {!need && (
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onClose} className={BTN_QUIET}>
              {failed ? "Keep old address" : "Cancel"}
            </button>
            {silent && (
              <button type="button" onClick={() => void save(silent)} className={BTN_SECONDARY}>
                Use it anyway
              </button>
            )}
            <button type="submit" disabled={!target || unchanged || busy} className={BTN_PRIMARY}>
              {busy ? "Connecting…" : failed ? "Try again" : paused ? "Save" : "Reconnect"}
            </button>
          </div>
        )}
      </form>
      {need && target && (
        <div className="mt-3">
          <ServerSetupQuestion
            need={need}
            host={target.host}
            account={sshAccount(target)}
            onAnswer={(answers) => void answer(answers)}
            onCancel={cancel}
          />
        </div>
      )}
    </ServerDialog>
  );
}
