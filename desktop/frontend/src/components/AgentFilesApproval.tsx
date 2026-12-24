import { useCallback, useEffect, useState } from "react";
import { EventsOn } from "../../bridge/runtime";
import { PeerAgentAnswer, PeerAgentRequests } from "../../bridge/commands";
import { Modal } from "./ui/Modal";
import { APPROVAL_LAYER } from "./ui/layers";
import type { AgentFilesRequest } from "../peer/agentFilesWords";
import { AgentCopyDetails } from "./AgentCopyDetails";
import { AgentRunDetails } from "./AgentRunDetails";

const BUTTON =
  "rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
const PRIMARY =
  "rounded-lg bg-[var(--text-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90";

// An agent's `lpm cp` or `lpm exec --on` waiting for a yes. Mounted at the app
// root, since it blocks the agent until someone answers here; closing it denies.
export function AgentFilesApproval() {
  const [requests, setRequests] = useState<AgentFilesRequest[]>([]);

  const refresh = useCallback(async () => {
    try {
      setRequests(((await PeerAgentRequests()) as AgentFilesRequest[]) ?? []);
    } catch {
      setRequests([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return EventsOn("agent-files-request", () => void refresh());
  }, [refresh]);

  const active = requests[0] ?? null;
  if (!active) return null;

  const answer = (decision: "deny" | "once" | "tab" | "project") => {
    void PeerAgentAnswer(active.id, decision);
    setRequests((cur) => cur.filter((r) => r.id !== active.id));
  };

  const always = active.kind === "run" && active.projectGrant;

  return (
    <Modal
      open
      onClose={() => answer("deny")}
      zIndexClassName={APPROVAL_LAYER}
      contentClassName="flex max-h-[85vh] w-[460px] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div className="min-h-0 overflow-y-auto px-6 pt-6">
        {active.kind === "run" ? <AgentRunDetails request={active} /> : <AgentCopyDetails request={active} />}
      </div>

      <div className="flex shrink-0 justify-end gap-2 px-6 pb-6 pt-5">
        <button type="button" onClick={() => answer("deny")} className={BUTTON}>
          Deny
        </button>
        {always && (
          <button type="button" onClick={() => answer("project")} className={BUTTON}>
            Always in this project
          </button>
        )}
        {active.tabGrant && !always && (
          <button type="button" onClick={() => answer("tab")} className={BUTTON}>
            Allow for this tab
          </button>
        )}
        <button type="button" onClick={() => answer("once")} className={PRIMARY}>
          Allow once
        </button>
      </div>
    </Modal>
  );
}
