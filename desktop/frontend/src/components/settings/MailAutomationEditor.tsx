import { useEffect, useMemo, useState } from "react";
import { ListAllJobs } from "../../../bridge/commands";
import type { ScheduledJob } from "../../hooks/useJobs";
import type { JobDraft } from "../../jobsFormat";
import { useAppStore } from "../../store/app";
import { JobEditorModal } from "../project-detail/jobs/JobEditorModal";
import type { MailAccount } from "./mailCommands";

// A new automation for an email arriving in `account`, made over Settings so an
// account being added beside it keeps what was typed.
export function MailAutomationEditor({
  account,
  slug,
  onClose,
  onSaved,
}: {
  account: MailAccount;
  // The connected computer the account is on; absent for this one.
  slug?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const projects = useAppStore((s) => s.projects);
  const [jobs, setJobs] = useState<ScheduledJob[]>([]);
  useEffect(() => {
    void ListAllJobs()
      .then((rows) => setJobs(Array.isArray(rows) ? (rows as ScheduledJob[]) : []))
      .catch(() => undefined);
  }, []);
  const draft = useMemo<Partial<JobDraft>>(
    () => ({ scheduleKind: "event", eventOn: "mailReceived", eventAccount: account.name }),
    [account.name],
  );
  return (
    <JobEditorModal
      open
      projects={projects.map((p) => p.name)}
      actionsFor={(project) => projects.find((p) => p.name === project)?.actions ?? []}
      knownIds={(project) => jobs.filter((j) => project === null || j.project === project).map((j) => j.id)}
      editing={null}
      newHost={slug}
      newDraft={draft}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
