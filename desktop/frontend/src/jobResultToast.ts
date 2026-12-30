import { runJobNow } from "./hooks/useJobCommands";
import { WAITING_LABEL, type JobAsk } from "./jobAsk";
import { askActions, followJobAsk } from "./jobAskToast";
import { toast } from "./notifications/toast";
import type { ToastAction, ToastOptions } from "./notifications/types";
import { toastProject } from "./toastProject";

export interface JobResult {
  jobId: string;
  /** What the user named it, else its id. */
  name: string;
  result: string;
  /** The project as a toast names it; empty for app-wide automations. */
  project: string;
  /** The project's own name, for the commands that act on the job. */
  projectKey: string;
  copy?: string;
  detail?: string;
  manual?: boolean;
  /** It finished, but the command that checks its work said no. */
  checksFailed?: boolean;
  /** The question it waits on. An older lpm sends only its id. */
  askId?: string;
  ask?: JobAsk;
}

// Opens the job in Automations; only the main window can.
export type OpenAutomation = (id: string, project: string | null) => void;

const runAgain = (job: JobResult) => runJobNow(job.projectKey, job.jobId);

/** A question as a card. A single yes or no is answered right on it; any other
 *  kind on the page `Answer` opens. It goes once the question is settled. */
function announceQuestion(job: JobResult, card: ToastOptions): void {
  const answers = askActions(job, job.ask);
  const { action: open, ...rest } = card;
  const askId = job.ask?.id ?? job.askId;
  // A toast that isn't let through closes before there is anything to stop.
  let closed = false;
  let unfollow = () => {};
  const id = toast.info(job.name, {
    ...rest,
    id: askId && `job-ask:${askId}`,
    needsYou: true,
    description: WAITING_LABEL,
    duration: 15000,
    ...(answers.length > 0
      ? { actions: answers, cancel: open && { ...open, label: "See the run" } }
      : { action: open && { ...open, label: "Answer" } }),
    onClose: () => {
      closed = true;
      unfollow();
    },
  });
  if (askId && !closed) unfollow = followJobAsk(job.jobId, askId, () => toast.dismiss(id));
}

/** A finished run as a card: the automation's name, its project, what the run
 *  itself reported, and the ways on from there. */
export function announceJobResult(job: JobResult, openAutomation?: OpenAutomation): void {
  const open: ToastAction | undefined = openAutomation && {
    label: "Open",
    onClick: () => openAutomation(job.jobId, job.project ? job.projectKey : null),
  };
  const card: ToastOptions = {
    tag: job.project || undefined,
    quote: job.detail || undefined,
    event: "automation",
    project: job.project ? toastProject(job.projectKey) : undefined,
    action: open,
  };
  const again: ToastAction = { label: "Run again", onClick: () => runAgain(job) };

  switch (job.result) {
    case "quiet":
      if (job.manual) toast(job.name, { ...card, description: "Found nothing to report" });
      return;
    case "asked":
      announceQuestion(job, card);
      return;
    case "found-work":
      toast.success(job.name, {
        ...card,
        description: job.copy ? `Found work, running in ${job.copy}` : "Found work",
      });
      return;
    case "completed":
      if (job.checksFailed) {
        toast.error(job.name, {
          ...card,
          description: "Finished, but its checks failed",
          retry: () => runAgain(job),
        });
        return;
      }
      toast.success(job.name, { ...card, description: "Finished", actions: [again] });
      return;
    case "error":
      toast.error(job.name, { ...card, description: "Hit a problem", retry: () => runAgain(job) });
      return;
    case "timed-out":
      toast.error(job.name, {
        ...card,
        description: "Ran past its time limit and was stopped",
        retry: () => runAgain(job),
      });
      return;
  }
}
