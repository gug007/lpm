import { useCallback, useEffect, useRef, useState } from "react";
import { PeerCheckSshAddress, PeerSetSshAddress } from "../../bridge/commands";
import { errorText } from "../hooks/useJobCommands";
import type { SetupAnswers, SetupNeed } from "./serverSetup";
import type { SshTarget } from "./sshTarget";
import type { SshIdentity } from "./usePeerState";

// Reaching a server at an address and saving it. The address is tried first and
// saved only once it worked, so whatever goes wrong, or closing the dialog half
// way, leaves the one in use alone. Answers are kept for this try only.
export function useSshAddress(slug: string, onSaved: () => void) {
  const [busy, setBusy] = useState(false);
  const [need, setNeed] = useState<SetupNeed | null>(null);
  const [identity, setIdentity] = useState<SshIdentity | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Where SSH got in but no lpm answered: the wrong server, or one whose lpm is
  // stopped, so saving it is asked first.
  const [silent, setSilent] = useState<SshTarget | null>(null);
  const target = useRef<SshTarget | null>(null);
  const answers = useRef<SetupAnswers>({});
  const attempt = useRef(0);

  const stop = useCallback(() => {
    attempt.current++;
    answers.current = {};
  }, []);
  useEffect(() => stop, [stop]);

  const settle = useCallback(() => {
    setBusy(false);
    setNeed(null);
    setIdentity(null);
    setError(null);
    setSilent(null);
  }, []);

  const work = useCallback(
    async (step: (mine: () => boolean) => Promise<void>) => {
      const id = ++attempt.current;
      const mine = () => attempt.current === id;
      settle();
      setBusy(true);
      try {
        await step(mine);
      } catch (err) {
        answers.current = {};
        if (mine()) setError(errorText(err));
      } finally {
        if (mine()) setBusy(false);
      }
    },
    [settle],
  );

  const save = useCallback(
    (to: SshTarget) =>
      work(async (mine) => {
        await PeerSetSshAddress(slug, to);
        if (mine()) onSaved();
      }),
    [slug, onSaved, work],
  );

  const run = useCallback(
    () =>
      work(async (mine) => {
        if (!target.current) return;
        const found = await PeerCheckSshAddress(slug, target.current, answers.current);
        if (!mine()) return;
        if (found.needs) {
          setNeed(found.needs);
          return;
        }
        answers.current = {};
        if (found.identity) setIdentity(found.identity);
        else if (found.target && found.silent) setSilent(found.target);
        else if (found.target) await save(found.target);
      }),
    [slug, save, work],
  );

  const start = useCallback(
    (to: SshTarget) => {
      target.current = to;
      answers.current = {};
      return run();
    },
    [run],
  );

  const answer = useCallback(
    (more: SetupAnswers) => {
      answers.current = { ...answers.current, ...more };
      return run();
    },
    [run],
  );

  const cancel = useCallback(() => {
    stop();
    settle();
  }, [stop, settle]);

  return { busy, need, identity, error, silent, start, answer, save, cancel };
}
