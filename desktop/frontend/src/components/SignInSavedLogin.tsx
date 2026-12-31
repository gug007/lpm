import { KeyRound, TriangleAlert } from "lucide-react";
import { THIS_COMPUTER, type SignInLogin } from "../signin";
import { SignInAccount } from "./SignInAccount";
import { PasswordInput } from "./sites/PasswordInput";
import { StatusChip } from "./ui/StatusChip";
import { Switch } from "./ui/Switch";

// The saved login lpm would type in for the agent, and the choice to let this
// project's agents sign in to the site from now on without asking. Once the site
// has refused its password, a field for the new one takes that choice's place.
export function SignInSavedLogin({
  login,
  accounts,
  project,
  always,
  password,
  onPick,
  onAlways,
  onPassword,
  onSave,
  disabled,
}: {
  login: SignInLogin;
  /** The project's logins for the site, when it has more than one. */
  accounts: SignInLogin[];
  project: string;
  always: boolean;
  password: string;
  onPick: (id: string) => void;
  onAlways: (always: boolean) => void;
  onPassword: (password: string) => void;
  onSave: () => void;
  disabled: boolean;
}) {
  const kept = `${login.shared ? "Shared" : "Saved"} login · ${login.keptOn || THIS_COMPUTER}`;
  const where = login.via ? `${kept} · via ${login.via}` : kept;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] px-3 py-2">
      <div className="flex items-center gap-2.5">
        <KeyRound size={14} className="shrink-0 text-[var(--text-muted)]" />
        <div className={login.wrongPassword ? "min-w-0 max-w-[50%]" : "min-w-0 flex-1"}>
          <SignInAccount
            login={login}
            accounts={accounts}
            project={project}
            disabled={disabled}
            onPick={onPick}
          />
          <p className="text-[11px] text-[var(--text-muted)]">
            {login.code === "key" ? `${where} + authenticator code` : where}
          </p>
        </div>
        {login.wrongPassword ? (
          <div className="min-w-0 flex-1">
            <PasswordInput
              label="New password"
              placeholder="New password"
              value={password}
              onChange={onPassword}
              onEnter={onSave}
              disabled={disabled}
            />
          </div>
        ) : (
          login.sensitive && (
            <StatusChip tone="attention">Email or money</StatusChip>
          )
        )}
      </div>
      {login.canFill && login.rule !== "touchId" && login.rule !== "self" && !login.shared && (
        <button
          type="button"
          role="switch"
          aria-checked={always}
          disabled={disabled}
          onClick={() => onAlways(!always)}
          className="flex w-fit items-center gap-2 rounded-md text-left text-[12px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          <Switch checked={always} />
          {login.via
            ? `Always let agents in ${project} sign in with this ${login.via} login, without asking`
            : `Always let agents in ${project} sign in to this site, without asking`}
        </button>
      )}
      {always && login.sensitive && (
        <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[var(--accent-amber-text)]">
          <TriangleAlert size={12} className="mt-px shrink-0" />
          This account can reach your email, money or other accounts. Any agent
          in {project} could then sign in to it with no one watching.
        </p>
      )}
    </div>
  );
}
