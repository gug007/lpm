import { useId, useState } from "react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { SetupStep as Step } from "../SetupStep";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";
import type { MailAccount, MailCommands } from "./mailCommands";

const TWO_STEP_URL = "https://myaccount.google.com/signinoptions/twosv";
const APP_PASSWORDS_URL = "https://myaccount.google.com/apppasswords";

const FIELD =
  "w-full rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2 py-1 text-sm placeholder:text-[var(--text-muted)]";
const LINK =
  "text-[12px] font-medium text-[var(--text-secondary)] underline underline-offset-2 hover:text-[var(--text-primary)]";

// Connecting Gmail with an app password: Google offers one once 2-Step
// Verification is on, shows its 16 letters once, and lpm signs in with them to
// check before keeping them. For an `account` whose password stopped working,
// only the new one is missing.
export function MailAccountForm({
  mail,
  account,
  onAdded,
  onCancel,
}: {
  mail: MailCommands;
  account?: MailAccount;
  onAdded: (account: MailAccount) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [address, setAddress] = useState(account?.address ?? "");
  const [name, setName] = useState(account && account.name !== account.address ? account.name : "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = address.trim() !== "" && password.trim() !== "" && !busy;

  const connect = async () => {
    if (!ready) return;
    setBusy(true);
    setProblem(null);
    try {
      onAdded(await mail.add(name, address, password));
    } catch (err) {
      setProblem(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 px-4 py-4">
      <ol className="space-y-4">
        <Step n={1} title="Turn on 2-Step Verification in your Google account" done={false} current>
          <button type="button" onClick={() => BrowserOpenURL(TWO_STEP_URL)} className={LINK}>
            Open 2-Step Verification
          </button>
        </Step>
        <Step n={2} title="Make an app password named lpm" done={false} current>
          <p className="text-[12px] leading-5 text-[var(--text-muted)]">
            Name it lpm and press Create. Google shows 16 letters once.
          </p>
          <button type="button" onClick={() => BrowserOpenURL(APP_PASSWORDS_URL)} className={LINK}>
            Open App passwords
          </button>
        </Step>
        <Step n={3} title="Paste it here" done={false} current busy={busy}>
          <div className="grid max-w-md grid-cols-[7rem_1fr] items-center gap-x-3 gap-y-2 text-[12px] text-[var(--text-secondary)]">
            <label htmlFor={`${id}-address`}>Gmail address</label>
            <input
              id={`${id}-address`}
              value={address}
              readOnly={!!account}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="you@gmail.com"
              autoComplete="off"
              spellCheck={false}
              className={FIELD}
            />
            <label htmlFor={`${id}-password`}>App password</label>
            <input
              id={`${id}-password`}
              type="password"
              autoFocus={!!account}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void connect();
              }}
              placeholder="16 letters from Google"
              autoComplete="off"
              spellCheck={false}
              className={FIELD}
            />
            <label htmlFor={`${id}-name`}>Name</label>
            <input
              id={`${id}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Optional, like Personal"
              autoComplete="off"
              spellCheck={false}
              className={FIELD}
            />
          </div>
          {problem && <p className="text-[12px] leading-snug text-[var(--accent-amber-text)]">{problem}</p>}
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void connect()} disabled={!ready} className={BTN_PRIMARY}>
              {busy ? "Signing in…" : account ? "Sign in" : "Connect"}
            </button>
            {onCancel && (
              <button type="button" onClick={onCancel} disabled={busy} className={BTN_SECONDARY}>
                Cancel
              </button>
            )}
          </div>
        </Step>
      </ol>
      <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
        The app password is kept with this machine's other secrets, never in a file. To cut lpm off, delete it on
        Google's App passwords page.
      </p>
    </div>
  );
}
