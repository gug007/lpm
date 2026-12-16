import { askerLabel, type AgentRunRequest } from "../peer/agentFilesWords";
import { AgentRequestRows } from "./AgentRequestRows";
import { useAppStore } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";

// What a command an agent asked to run on another computer would do, for the
// approval dialog (AgentFilesApproval).
export function AgentRunDetails({ request }: { request: AgentRunRequest }) {
  const project = useAppStore((s) => displayNameForProjectName(request.project, s.projects));
  return (
    <>
      <h2 className="text-base font-semibold text-[var(--text-primary)]">
        Let {askerLabel({ ...request, project })} run a command on {request.machine}?
      </h2>
      <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
        It runs as your account there, so it can change anything you can.
        {request.code && ` The code in this project goes there first, uncommitted changes included.`} Nothing{" "}
        {request.code ? "is sent or runs" : "runs"} until you allow it.
      </p>

      <AgentRequestRows
        rows={[
          ["Run", request.command],
          ["In", request.cwd],
          ...(request.code ? [["Send", request.code] as [string, string]] : []),
          ...(request.brings?.length ? [["Back", request.brings.join("\n")] as [string, string]] : []),
        ]}
      />

      {request.tabGrant && (
        <p className="mt-3 text-[12px] leading-snug text-[var(--text-muted)]">
          Allow for this tab lets it run any command on {request.machine}, with or without your code, until the tab
          closes.
        </p>
      )}
    </>
  );
}
