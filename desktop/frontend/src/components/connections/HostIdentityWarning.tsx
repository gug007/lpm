import { MACHINE as M } from "../../machineWords";
import { CopyCommandButton } from "./CopyCommandButton";

// A server that answers with another SSH identity than the one saved here. Only
// the person can tell a reinstall from someone in between, so this says when it
// is safe and how to go on, and never does it for them.
export function HostIdentityWarning({ name, command }: { name: string; command: string | null }) {
  return (
    <div className="mt-1.5 space-y-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
      <p className="break-words">
        If you reinstalled {name}, or its address moved to another machine,{" "}
        {command
          ? `run this on ${M.thisMachine} and reconnect.`
          : `remove its old entry from ~/.ssh/known_hosts on ${M.thisMachine} and reconnect.`}
      </p>
      {command && (
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 select-text break-all rounded-md bg-[var(--bg-active)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)]">
            {command}
          </code>
          <CopyCommandButton command={command} />
        </div>
      )}
      <p>
        <span className="text-[var(--accent-red-text)]">If neither is true, don't connect.</span> Someone may be
        intercepting the connection.
      </p>
    </div>
  );
}
