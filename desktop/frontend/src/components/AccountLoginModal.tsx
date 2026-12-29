import { useEffect, useRef, useState } from "react";
import { toast } from "../notifications/toast";
import { Modal } from "./ui/Modal";
import { InteractivePane } from "./InteractivePane";
import { AccountLoginStatusStrip } from "./AccountLoginStatusStrip";
import { BTN_PRIMARY, BTN_SECONDARY } from "./ui/buttons";
import { StopTerminal } from "../../bridge/commands";
import { ACCOUNT_TOOLS, type AccountTool } from "../accountTools";
import { loginToKeep, signedInAlone, type AccountLoginStatus } from "../accountLoginStatus";
import { useAccountLoginLink } from "../hooks/useAccountLoginLink";

const POLL_MS = 2000;

interface AccountLoginModalProps {
  tool: AccountTool;
  account: { id: string; label: string };
  // Starts the login terminal on the account's machine; a paired machine's is
  // attached here.
  startLogin: (id: string) => Promise<string>;
  // The account's sign-in as the accounts list last read it.
  status: AccountLoginStatus;
  // The projects set to the account, by name.
  projects?: string[];
  // Reads the accounts again: while waiting, once signed in, and once the
  // terminal is gone.
  refresh: () => Promise<void>;
  // Told whether the account was signed in as it closed.
  onClose: (signedIn: boolean) => void;
}

// Hosts a live login terminal signing Claude or Codex in under the account's
// own folder. Mounted only while signing in (parent renders it conditionally), so
// the PTY's lifetime is the mount's: started on mount (and again on Sign in
// again), killed on unmount, with statuses refreshed afterwards to reflect a
// completed login. A login another account also holds is not done: the modal
// keeps waiting for a different account. Nor is the login the account already
// had when signing in again: that takes a new one, or the CLI finishing well.
// Coming back as someone else is done too, but says so before it's kept.
export function AccountLoginModal({
  tool,
  account,
  startLogin,
  status,
  projects = [],
  refresh,
  onClose,
}: AccountLoginModalProps) {
  const [terminalId, setTerminalId] = useState<string | null>(null);
  const idRef = useRef<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [was] = useState(() => loginToKeep(status));
  const [before, setBefore] = useState(() => (signedInAlone(status) ? status.email : null));
  const replaced = before === null || exitCode === 0 || (before !== "" && status.email !== before);
  const done = signedInAlone(status) && replaced;
  const changedFrom = done && was && status.email && status.email !== was ? was : null;
  // A sign-in that gave up changes nothing more until it's started again.
  const failed = exitCode !== null && exitCode !== 0;
  const link = useAccountLoginLink(exitCode === null ? terminalId : null);

  useEffect(() => {
    let cancelled = false;
    startLogin(account.id)
      .then((id) => {
        if (cancelled) {
          StopTerminal(id).catch(() => {});
          return;
        }
        idRef.current = id;
        setTerminalId(id);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(`Failed to start sign-in: ${err}`);
          onClose(false);
        }
      });
    return () => {
      cancelled = true;
      if (idRef.current) {
        StopTerminal(idRef.current).catch(() => {});
        idRef.current = null;
      }
      void refreshRef.current();
    };
    // account.id is stable for the mount; the callbacks are read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id, attempt]);

  useEffect(() => {
    if (done) {
      void refreshRef.current();
      return;
    }
    if (failed) return;
    const timer = window.setInterval(() => void refreshRef.current(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [done, failed]);

  // Read before the exit counts, so a finished sign-in never shows the login it
  // replaced. The terminal a retry stopped exits too, and says nothing.
  const exited = (id: string, code: number) => {
    void refreshRef.current().finally(() => {
      if (idRef.current === id) setExitCode(code);
    });
  };

  const retry = () => {
    setBefore(signedInAlone(status) ? status.email : null);
    setTerminalId(null);
    setExitCode(null);
    setAttempt((n) => n + 1);
  };

  return (
    <Modal
      open
      onClose={() => onClose(done)}
      closeOnBackdrop={done}
      closeOnEscape={done}
      zIndexClassName="z-[60]"
      contentClassName="flex h-[560px] w-[820px] max-w-[92vw] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
            Sign in — {account.label}
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            {ACCOUNT_TOOLS[tool].signIn}
          </p>
        </div>
        <button onClick={() => onClose(done)} className={done ? BTN_PRIMARY : BTN_SECONDARY}>
          {changedFrom ? "Use this one" : done ? "Done" : "Cancel"}
        </button>
      </div>
      <AccountLoginStatusStrip
        tool={tool}
        account={account.label}
        projects={projects}
        status={status}
        done={done}
        changedFrom={changedFrom}
        ended={exitCode !== null}
        link={link}
        onRetry={retry}
      />
      <div className="flex min-h-0 flex-1 flex-col bg-[var(--terminal-bg)]">
        {terminalId ? (
          <InteractivePane
            key={terminalId}
            terminalId={terminalId}
            visible
            onExit={(code) => exited(terminalId, code)}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-muted)]">
            Starting sign-in…
          </div>
        )}
      </div>
    </Modal>
  );
}
