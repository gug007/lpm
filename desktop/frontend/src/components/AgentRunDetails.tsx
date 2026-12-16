import { askerLabel, type AgentRunRequest } from "../peer/agentFilesWords";
import { AgentRequestRows } from "./AgentRequestRows";
import { useAppStore } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";

const NOTE = "mt-3 text-[12px] leading-snug text-[var(--text-muted)]";

// What a command an agent asked to run on another computer would do, for the
// approval dialog (AgentFilesApproval).
export function AgentRunDetails({ request }: { request: AgentRunRequest }) {
  const project = useAppStore((s) => displayNameForProjectName(request.project, s.projects));
  const { machine } = request;
  const rows: [string, string][] = [["Run", request.command]];
  if (request.parts) rows.push(["Parts", `${request.parts}, each on the first free computer`]);
  rows.push(["In", request.cwd]);
  if (request.code) rows.push(["Send", request.code]);
  if (request.setup) rows.push(["First", request.setup]);
  if (request.brings?.length) rows.push(["Back", request.brings.join("\n")]);
  return (
    <>
      <h2 className="text-base font-semibold text-[var(--text-primary)]">
        Let {askerLabel({ ...request, project })} run a command on {machine}?
      </h2>
      <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
        It runs as your account there, so it can change anything you can.
        {request.code && ` The code in this project goes there first, uncommitted changes included.`}
        {request.setup && ` Its setup script runs before the command when it's needed.`} Nothing{" "}
        {request.code ? "is sent or runs" : "runs"} until you allow it.
      </p>

      <AgentRequestRows rows={rows} />

      {request.projectGrant ? (
        <p className={NOTE}>
          Always lets agents in {project} run any command on {machine}. Switch it off in the menu at the foot of the
          project.
        </p>
      ) : (
        request.tabGrant && (
          <p className={NOTE}>
            Allow for this tab lets it run any command on {machine}, with or without your code, until the tab closes.
          </p>
        )
      )}
    </>
  );
}
