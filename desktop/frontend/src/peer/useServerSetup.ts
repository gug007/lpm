import { useCallback, useEffect, useRef, useState } from "react";
import { PeerAddSshHost } from "../../bridge/commands";
import { EventsOnReady } from "../../bridge/runtime";
import { errorText } from "../hooks/useJobCommands";
import type { SshTarget } from "./sshTarget";
import {
  SERVER_SETUP_EVENT,
  applyProgress,
  failActive,
  failureOf,
  initialSteps,
  type SetupAnswers,
  type SetupFailure,
  type SetupNeed,
  type SetupProgress,
  type StepView,
} from "./serverSetup";

// One server setup, shown step by step. A question from the server (trust it,
// a password) ends a run; answering starts the next run with everything
// answered so far. Answers live in a ref for this setup only and are dropped
// when it ends, however it ends.
export function useServerSetup() {
  const [steps, setSteps] = useState<StepView[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SetupFailure | null>(null);
  const [need, setNeed] = useState<SetupNeed | null>(null);
  const answers = useRef<SetupAnswers>({});
  const job = useRef<{ target: SshTarget; install: boolean } | null>(null);
  const live = useRef(true);
  const current = useRef<string | null>(null);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      answers.current = {};
    };
  }, []);

  // A run after an answer keeps the steps already shown: the server repeats
  // them, and starting the list over would flash it back to empty.
  const run = useCallback(async (fresh: boolean): Promise<string | null> => {
    const task = job.current;
    if (!task) return null;
    const id = crypto.randomUUID();
    current.current = id;
    const mine = () => live.current && current.current === id;
    if (fresh) setSteps(initialSteps());
    setBusy(true);
    setFailure(null);
    setNeed(null);
    const fail = (why: SetupFailure) => {
      answers.current = {};
      if (!mine()) return;
      setFailure({ ...why, target: task.target });
      setSteps((s) => (s ? failActive(s) : s));
    };
    const off = await EventsOnReady(SERVER_SETUP_EVENT, (p: SetupProgress) => {
      if (p.id === id && mine()) setSteps((s) => applyProgress(s ?? initialSteps(), p));
    });
    try {
      const outcome = await PeerAddSshHost(task.target, "", task.install, answers.current, id);
      if (outcome.needs) {
        if (mine()) setNeed(outcome.needs);
        return null;
      }
      if (outcome.stopped) {
        fail(outcome.stopped);
        return null;
      }
      answers.current = {};
      return outcome.paired?.slug ?? null;
    } catch (err) {
      fail(failureOf(errorText(err), task.target.host));
      return null;
    } finally {
      off();
      if (mine()) setBusy(false);
    }
  }, []);

  const start = useCallback(
    (target: SshTarget, install: boolean) => {
      answers.current = {};
      job.current = { target, install };
      return run(true);
    },
    [run],
  );

  const answer = useCallback(
    (more: SetupAnswers) => {
      answers.current = { ...answers.current, ...more };
      return run(false);
    },
    [run],
  );

  const cancel = useCallback(() => {
    answers.current = {};
    job.current = null;
    current.current = null;
    setBusy(false);
    setNeed(null);
    setSteps(null);
    setFailure(null);
  }, []);

  // Nothing can be typed or started while a run, or its question, is open.
  return { steps, busy, locked: busy || !!need, failure, need, start, answer, cancel };
}
