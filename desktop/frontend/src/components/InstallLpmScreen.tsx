import { useEffect, useRef, useState } from "react";
import { PeerState } from "../../bridge/commands";
import {
  parseSshTarget,
  sshAccount,
  SSH_TARGET_HINT,
  type SshTarget,
} from "../peer/sshTarget";
import type { PeerStateShape } from "../peer/usePeerState";
import { useServerSetup } from "../peer/useServerSetup";
import { useAppStore } from "../store/app";
import { modalErrorTextClass, modalInputClass, modalInputDefaults } from "../forms/styles";
import { ServerSetupSteps } from "./connections/ServerSetupSteps";
import { ServerSetupQuestion } from "./connections/ServerSetupQuestion";

// The same one-field setup as Settings → Connections → Add a Linux host. Once
// the server is paired, the picker carries on to adding a project on it.
export function InstallLpmScreen() {
  const addProjectForPeer = useAppStore((s) => s.addProjectForPeer);
  const [value, setValue] = useState("");
  const [install, setInstall] = useState(true);
  const setup = useServerSetup();
  // Backing out mid-install still pairs the server; it just shouldn't reopen
  // the picker afterwards.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const target = parseSshTarget(value);
  const host = target?.host ?? "the server";

  const finish = async (slug: string | null, t: SshTarget) => {
    if (!slug) return;
    const peer = ((await PeerState()) as PeerStateShape).peers.find((p) => p.slug === slug);
    if (mounted.current) addProjectForPeer(slug, peer?.alias || t.host, true);
  };

  const submit = async () => {
    if (!target || setup.locked) return;
    await finish(await setup.start(target, install), target);
  };

  return (
    <div className="flex flex-col gap-3 px-4 pb-4 pt-1.5">
      <label className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">Server</span>
        <input
          {...modalInputDefaults}
          autoFocus
          value={value}
          disabled={setup.locked}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void submit();
          }}
          placeholder="user@server"
          className={modalInputClass}
        />
        {!setup.steps && (
          <span className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            {target || !value.trim()
              ? "What you'd type after ssh. lpm installs and pairs itself there."
              : SSH_TARGET_HINT}
          </span>
        )}
      </label>
      <label className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
        <input
          type="checkbox"
          checked={install}
          disabled={setup.locked}
          onChange={(e) => setInstall(e.target.checked)}
          className="accent-[var(--accent-cyan)]"
        />
        Install lpm on the server if it isn't there yet
      </label>
      {setup.steps && <ServerSetupSteps steps={setup.steps} host={host} waiting={!!setup.need} />}
      {setup.need && target && (
        <ServerSetupQuestion
          need={setup.need}
          host={host}
          account={sshAccount(target)}
          onAnswer={(answers) => void setup.answer(answers).then((slug) => finish(slug, target))}
          onCancel={setup.cancel}
        />
      )}
      {setup.error && (
        <p className={`${modalErrorTextClass} select-text whitespace-pre-line`}>{setup.error}</p>
      )}
      {!setup.need && (
        <button
          onClick={() => void submit()}
          disabled={!target || setup.busy}
          className="rounded-lg bg-[var(--text-primary)] px-4 py-2 text-[13px] font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {setup.busy ? "Setting up…" : setup.error ? "Try again" : "Connect"}
        </button>
      )}
    </div>
  );
}
