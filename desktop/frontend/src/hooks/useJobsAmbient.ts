import { useEffect, useState } from "react";
import { EventsOn } from "../../bridge/runtime";
import { ListAllJobs } from "../../bridge/commands";
import { isOpenAsk } from "../jobAsk";
import type { JobInfo } from "../jobsFormat";
import { publishJobsAtWork } from "../store/jobsAtWork";

export interface JobsAmbient {
  running: number;
  unread: number;
  // Jobs waiting on the user to answer a question.
  waiting: number;
  // None of them starts by itself, on any computer in reach.
  paused: boolean;
}

/** Ambient scheduled-job state for the sidebar footer: how many jobs are
 *  waiting on the user, how many are running, and how many have results the
 *  user hasn't read. The ones at work also get a line under their projects. A headless run is otherwise invisible outside a transient
 *  toast. */
export function useJobsAmbient(): JobsAmbient {
  const [running, setRunning] = useState(0);
  const [unread, setUnread] = useState(0);
  const [waiting, setWaiting] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      ListAllJobs()
        .then((rows) => {
          if (!alive) return;
          // What a computer that isn't answering listed last is kept for the
          // list, not counted as live.
          const list = Array.isArray(rows)
            ? (rows as JobInfo[]).filter((r) => !r.offline)
            : [];
          setWaiting(list.filter((r) => isOpenAsk(r.ask)).length);
          const able = list.filter((r) => r.valid);
          setPaused(able.length > 0 && able.every((r) => r.paused !== undefined));
          setRunning(list.filter((r) => r.running === true).length);
          setUnread(list.filter((r) => (r.unread ?? 0) > 0).length);
          publishJobsAtWork(list);
        })
        .catch(() => {});
    };
    refresh();
    const cancelStatus = EventsOn("job-status", refresh);
    const cancelSeen = EventsOn("job-seen", refresh);
    return () => {
      alive = false;
      if (typeof cancelStatus === "function") cancelStatus();
      if (typeof cancelSeen === "function") cancelSeen();
    };
  }, []);
  return { running, unread, waiting, paused };
}
