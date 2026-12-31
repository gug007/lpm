import { Server } from "lucide-react";
import type { main } from "../../../bridge/models";
import { matchingSshHosts, sshHostAddress } from "../../sshConfigHosts";

// The servers in this computer's SSH config that fit what is typed so far, to
// click instead of typing the rest. Nothing when there are none.
export function SshConfigHostList({
  hosts,
  typed,
  onPick,
}: {
  hosts: main.SSHConfigHost[];
  typed: string;
  onPick: (name: string) => void;
}) {
  const shown = matchingSshHosts(hosts, typed);
  if (shown.length === 0) return null;
  return (
    <div className="min-w-0 flex-1" role="group" aria-label="From your SSH config">
      <p className="mb-1 text-[11px] text-[var(--text-muted)]">From your SSH config</p>
      {shown.map((h) => (
        <button
          key={h.name}
          type="button"
          onClick={() => onPick(h.name)}
          className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-1.5 text-left text-[13px] outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)]"
        >
          <Server size={13} className="shrink-0 text-[var(--text-muted)]" />
          <span className="w-28 shrink-0 truncate text-[var(--text-primary)]" title={h.name}>
            {h.name}
          </span>
          <span className="min-w-0 truncate text-[12px] text-[var(--text-muted)]">{sshHostAddress(h)}</span>
        </button>
      ))}
    </div>
  );
}
