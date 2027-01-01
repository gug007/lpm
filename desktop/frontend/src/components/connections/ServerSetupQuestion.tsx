import { useState } from "react";
import type { SetupAnswers, SetupNeed } from "../../peer/serverSetup";
import { modalErrorTextClass, modalInputClass, modalInputDefaults } from "../../forms/styles";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";

// What a server setup stopped to ask: whether to trust a machine this computer
// has never connected to, the login password, or sudo's. A password typed here
// goes to that one run and is not kept anywhere.
export function ServerSetupQuestion({
  need,
  host,
  account,
  autoFocus = true,
  action = "Continue",
  trustTitle = `This computer hasn't connected to ${host} before`,
  onAnswer,
  onCancel,
}: {
  need: SetupNeed;
  host: string;
  account: string;
  autoFocus?: boolean;
  action?: string;
  trustTitle?: string;
  onAnswer: (answers: SetupAnswers) => void;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState("");

  const submit = () => {
    if (need.kind === "trustHost") return onAnswer({ trustHost: true });
    if (!password) return;
    onAnswer(need.kind === "password" ? { password } : { sudoPassword: password });
    setPassword("");
  };

  const buttons = (label: string, ready: boolean) => (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onCancel} className={BTN_QUIET}>
        Cancel
      </button>
      <button type="submit" disabled={!ready} className={BTN_PRIMARY}>
        {label}
      </button>
    </div>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2.5 text-[12px] text-[var(--text-secondary)]"
    >
      {need.kind === "trustHost" ? (
        <>
          <p className="font-medium text-[var(--text-primary)]">{trustTitle}</p>
          {need.fingerprint ? (
            <>
              <p className="leading-relaxed">
                Trust it only if this is {host}'s {need.keyType ?? ""} key fingerprint:
              </p>
              <code className="select-text break-all rounded-md bg-[var(--bg-primary)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)]">
                {need.fingerprint}
              </code>
              {need.keyType && (
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  On {host}, ssh-keygen -lf /etc/ssh/ssh_host_{need.keyType.toLowerCase()}_key.pub shows it.
                </p>
              )}
            </>
          ) : (
            <p className="leading-relaxed">
              lpm couldn't read its fingerprint to show you. Trust it only if you're sure this is the
              right machine.
            </p>
          )}
          {buttons("Trust and continue", true)}
        </>
      ) : (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="font-medium text-[var(--text-primary)]">
              {need.kind === "password" ? `Password for ${account}` : `sudo password on ${host}`}
            </span>
            <input
              {...modalInputDefaults}
              type="password"
              autoFocus={autoFocus}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={modalInputClass}
            />
          </label>
          {need.retry && (
            <p className={modalErrorTextClass}>
              {need.kind === "password"
                ? `${host} didn't accept that password. Try again.`
                : "sudo didn't accept that password. Try again."}
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            {need.kind === "password"
              ? `Used once to add lpm's key to ${host}, so it won't ask again. lpm doesn't keep it.`
              : `lpm needs root on ${host} for this. The password is used this once, and not kept.`}
          </p>
          {buttons(action, password.length > 0)}
        </>
      )}
    </form>
  );
}
