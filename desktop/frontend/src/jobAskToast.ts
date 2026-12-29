import { AnswerJobQuestion, ListAllJobs } from "../bridge/commands";
import { EventsOn } from "../bridge/runtime";
import { errorText } from "./errorText";
import { noLabel, waitingAsks, yesLabel, yesNoQuestion, type JobAsk } from "./jobAsk";
import type { JobInfo } from "./jobsFormat";
import { toast } from "./notifications/toast";
import type { ToastAction } from "./notifications/types";

export interface AskedJob {
  projectKey: string;
  jobId: string;
}

/** The question's own two answers, when it's a single yes or no. */
export function askActions({ projectKey, jobId }: AskedJob, ask: JobAsk | undefined): ToastAction[] {
  const question = ask && yesNoQuestion(ask);
  if (!question) return [];
  const answer = (label: string, yes: boolean): ToastAction => ({
    label,
    onClick: () =>
      void AnswerJobQuestion(projectKey, jobId, ask.id, { [question.id]: yes }).catch((err: unknown) =>
        toast.error(errorText(err)),
      ),
  });
  return [answer(yesLabel(question), true), answer(noLabel(question), false)];
}

/** Calls `onSettled` once the question no longer waits: answered in the app, on
 * a phone or in Telegram, skipped, or out of time. Returns how to stop. */
export function followJobAsk(jobId: string, askId: string, onSettled: () => void): () => void {
  let following = true;
  const stop = () => {
    following = false;
    cancel();
  };
  const check = async (payload: { jobId?: string } | null) => {
    if (payload?.jobId && payload.jobId !== jobId) return;
    const rows = (await ListAllJobs().catch(() => [])) as JobInfo[];
    const known = Array.isArray(rows) && rows.some((row) => row.id === jobId && !row.offline);
    if (!following || !known) return;
    if (rows.some((row) => waitingAsks(row).some((ask) => ask.id === askId))) return;
    stop();
    onSettled();
  };
  const cancel = EventsOn("job-status", (payload) => void check(payload as { jobId?: string } | null));
  return stop;
}
