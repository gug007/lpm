import { useCallback, useEffect, useRef, useState } from "react";
import { replyInThread, replyLanded, type JobHere, type ReplyUnderWay } from "../../../jobLiveRuns";
import type { JobThread } from "../../../jobsFormat";

// The message this conversation waits on an answer to, from when it's sent
// until the answer is part of the history. The job's row says which one that
// is, whoever sent it and from wherever; what was sent from this page fills in
// before the row does, and for an older lpm that never says.
//
// `historyIsCurrent` is false while the history is still being read again after
// the row changed: a reply that just ended stays up until its entry is there.
export function useReplyUnderWay(thread: JobThread | undefined, job: JobHere, historyIsCurrent: boolean) {
  const [sent, setSent] = useState<ReplyUnderWay | null>(null);
  const sawRunning = useRef(false);
  const last = useRef<ReplyUnderWay | null>(null);
  const live = replyInThread(thread, job.run);
  const running = job.running === true;

  useEffect(() => {
    if (live) last.current = live;
    else if (historyIsCurrent) last.current = null;
  });

  useEffect(() => {
    if (running) {
      sawRunning.current = true;
    } else if (sawRunning.current && historyIsCurrent) {
      sawRunning.current = false;
      setSent(null);
    }
  }, [running, historyIsCurrent]);

  const landed = sent !== null && thread !== undefined && replyLanded(thread, sent);
  useEffect(() => {
    if (landed) setSent(null);
  }, [landed]);

  const noteSent = useCallback((reply: ReplyUnderWay) => {
    sawRunning.current = false;
    setSent(reply);
  }, []);

  const waiting = live ?? sent ?? (historyIsCurrent ? null : last.current);
  const reply = waiting && thread && !replyLanded(thread, waiting) ? waiting : null;
  // Whether the run going now is this conversation's, even once its answer is in.
  const ours = live !== null || reply !== null;
  return { reply, ours, noteSent };
}
