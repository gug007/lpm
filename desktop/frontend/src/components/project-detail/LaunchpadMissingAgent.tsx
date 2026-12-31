import { TriangleAlert } from "lucide-react";
import { agentName } from "../../agentHandoff";
import type { MissingLaunchAgent } from "../../hooks/useMissingAgent";
import { BTN_PRIMARY_TONE } from "../ui/buttons";

// In the new tab box: the picked agent isn't on the project's computer, and the
// command that puts it there.
export function LaunchpadMissingAgent({ missing, onInstall }: { missing: MissingLaunchAgent; onInstall: () => void }) {
  const { agent, install, where } = missing;
  return (
    <div
      role="status"
      className="mx-2 mb-2 flex items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[color-mix(in_srgb,var(--accent-amber)_8%,transparent)] py-1.5 pl-3 pr-1.5 text-[12.5px] text-[var(--text-primary)]"
    >
      <TriangleAlert size={14} aria-hidden className="shrink-0 text-[var(--accent-amber-text)]" />
      <span className="min-h-[26px] content-center">
        {agentName(agent)} isn't installed on {where}
        {!install && ". Installing it takes Node.js, which isn't there either."}
      </span>
      {install && (
        <>
          <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-[var(--text-muted)]" title={install}>
            {install}
          </code>
          <button
            type="button"
            onClick={onInstall}
            className={`shrink-0 rounded-md ${BTN_PRIMARY_TONE} px-2.5 py-[5px] text-xs font-medium`}
          >
            Install
          </button>
        </>
      )}
    </div>
  );
}
