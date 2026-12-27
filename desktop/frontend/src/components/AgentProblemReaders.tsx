import { useMemo } from "react";
import { useAppStore } from "../store/app";
import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { STATUS_ERROR } from "../types";
import { AgentProblemReader } from "./AgentProblemReader";

/** Finds out why each agent stopped on a problem did, once per problem, for
 *  everything that shows it. Draws nothing. */
export function AgentProblemReaders() {
  const projects = useAppStore((s) => s.projects);
  const terminalEntries = useGlobalAgentStatus((s) => s.entries);
  const stopped = useMemo(
    () =>
      [...projects, { name: GLOBAL_TERMINALS_KEY, isRemote: false, statusEntries: terminalEntries }].flatMap((project) =>
        (project.statusEntries ?? []).flatMap((entry) =>
          entry.value === STATUS_ERROR && entry.paneID ? [{ project, entry, terminalId: entry.paneID }] : [],
        ),
      ),
    [projects, terminalEntries],
  );
  return stopped.map(({ project, entry, terminalId }) => (
    <AgentProblemReader
      key={`${terminalId} ${entry.key} ${entry.timestamp}`}
      project={project}
      statusKey={entry.key}
      terminalId={terminalId}
    />
  ));
}
