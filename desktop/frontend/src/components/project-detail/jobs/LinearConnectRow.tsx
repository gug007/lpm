import { useEffect, useState } from "react";
import { Row, TIME_INPUT_CLASS } from "./JobFormRows";
import { linearOn } from "./eventChoices";
import { errorText } from "../../../hooks/useJobCommands";

const LINK = "font-medium text-[var(--accent-cyan-text)] hover:underline disabled:opacity-50 disabled:no-underline";

// Whether the computer the automation runs on (`host`, undefined for this one)
// holds a Linear API key, with a field to paste one and a way to forget it.
export function LinearConnectRow({ host }: { host: string | undefined }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const linear = linearOn(host);

  useEffect(() => {
    let live = true;
    setConnected(null);
    linearOn(host)
      .status()
      .then(
        (s) => live && setConnected(Boolean(s?.connected)),
        () => live && setConnected(false),
      );
    return () => {
      live = false;
    };
  }, [host]);

  const run = async (step: () => Promise<boolean>) => {
    setBusy(true);
    setProblem(null);
    try {
      setConnected(await step());
      setKey("");
    } catch (err) {
      setProblem(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const connect = () => run(() => linear.connect(key).then(() => true));
  const disconnect = () => run(() => linear.disconnect().then(() => false));

  if (connected === null) return null;
  // One row of the card it sits in, notes and all.
  return (
    <div>
      {connected ? (
        <Row label="Linear">
          <span className="flex items-center gap-3 text-[13px] text-[var(--text-secondary)]">
            Connected
            <button type="button" disabled={busy} onClick={() => void disconnect()} className={LINK}>
              Disconnect
            </button>
          </span>
        </Row>
      ) : (
        <Row label="Linear API key">
          <span className="flex min-w-0 flex-1 items-center justify-end gap-3">
            <input
              type="password"
              aria-label="Linear API key"
              value={key}
              placeholder="lin_api_…"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && key.trim()) {
                  e.preventDefault();
                  void connect();
                }
              }}
              className={`${TIME_INPUT_CLASS} min-w-0 flex-1 placeholder:text-[var(--text-muted)]`}
            />
            <button type="button" disabled={busy || !key.trim()} onClick={() => void connect()} className={`${LINK} text-[13px]`}>
              {busy ? "Checking…" : "Connect"}
            </button>
          </span>
        </Row>
      )}
      {!connected && (
        <p className="px-4 pb-2.5 text-[12px] leading-snug text-[var(--text-muted)]">
          Make a personal API key in Linear under Settings › Security & access. It stays on the computer this
          automation runs on.
        </p>
      )}
      {problem && (
        <p className="px-4 pb-2.5 text-[12px] leading-snug text-[var(--accent-amber-text)]">{problem}</p>
      )}
    </div>
  );
}
