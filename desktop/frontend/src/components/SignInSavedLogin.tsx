import { KeyRound, TriangleAlert } from "lucide-react";
import { THIS_COMPUTER, type SignInLogin } from "../signin";

// The saved login lpm would type in for the agent, and the choice to let this
// project's agents sign in to the site from now on without asking.
export function SignInSavedLogin({
  login,
  project,
  always,
  onAlways,
  disabled,
}: {
  login: SignInLogin;
  project: string;
  always: boolean;
  onAlways: (always: boolean) => void;
  disabled: boolean;
}) {
  const kept = `${login.shared ? "Shared" : "Saved"} login · ${login.keptOn || THIS_COMPUTER}`;
  const where = login.via ? `${kept} · via ${login.via}` : kept;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] px-3 py-2">
      <div className="flex items-center gap-2.5">
        <KeyRound size={14} className="shrink-0 text-[var(--text-muted)]" />
        <div className="min-w-0">
          <p className="truncate text-[13px] text-[var(--text-primary)]">
            {login.username}
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            {login.code === "key" ? `${where} + authenticator code` : where}
          </p>
        </div>
      </div>
      {login.rule !== "touchId" && (
        <label className="flex w-fit cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={always}
            disabled={disabled}
            onChange={(e) => onAlways(e.target.checked)}
            className="h-3 w-3 accent-[var(--accent-blue)]"
          />
          {login.via
            ? `Always let agents in ${project} sign in with this ${login.via} login, without asking`
            : `Always let agents in ${project} sign in to this site, without asking`}
        </label>
      )}
      {always && login.sensitive && (
        <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[var(--accent-amber)]">
          <TriangleAlert size={12} className="mt-px shrink-0" />
          This account can reach your email, money or other accounts. Any agent
          in {project} could then sign in to it with no one watching.
        </p>
      )}
    </div>
  );
}
