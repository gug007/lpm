import { useCallback, useEffect, useRef, useState } from "react";
import { CancelSSHListFolders, CheckSSHProject } from "../../bridge/commands";
import type { SetupNeed } from "../peer/serverSetup";
import type { SshTarget } from "../peer/sshTarget";
import type { SshIdentity } from "../peer/usePeerState";
import { errorText } from "./useJobCommands";

/** Why a server or its folder can't be reached; `field` is "" when none of the
 *  form's fields explains it. */
export interface SshFault {
  field: "host" | "user" | "port" | "key" | "dir" | "";
  words: string;
}

// sshcheck.rs
interface Answer {
  fault?: SshFault;
  needs?: SetupNeed;
  identity?: SshIdentity | null;
  cancelled?: boolean;
}

export type SshQuestion = { need: SetupNeed } | { identity: SshIdentity };

/** Tries an SSH project's login and folder before it is added. Whatever is being
 *  asked is dropped when the form closes. */
export function useSshCheck(open: boolean) {
  const [checking, setChecking] = useState(false);
  const [fault, setFault] = useState<SshFault | null>(null);
  const [question, setQuestion] = useState<SshQuestion | null>(null);
  const asked = useRef<string | null>(null);

  const clear = useCallback(() => {
    const id = asked.current;
    asked.current = null;
    if (id) void CancelSSHListFolders(id).catch(() => {});
    setChecking(false);
    setFault(null);
    setQuestion(null);
  }, []);
  useEffect(() => (open ? clear : undefined), [open, clear]);

  /** True when the project can be added. */
  const run = useCallback(
    async (ssh: SshTarget & { dir: string }, trustHost: boolean): Promise<boolean> => {
      clear();
      const id = crypto.randomUUID();
      asked.current = id;
      setChecking(true);
      const answer: Answer | null = await CheckSSHProject(id, ssh, trustHost).catch((err) => ({
        fault: { field: "", words: errorText(err) },
      }));
      if (asked.current !== id) return false;
      asked.current = null;
      setChecking(false);
      if (answer?.needs) setQuestion({ need: answer.needs });
      else if (answer?.identity) setQuestion({ identity: answer.identity });
      else if (answer?.fault) setFault(answer.fault);
      else return !answer?.cancelled;
      return false;
    },
    [clear],
  );

  return { checking, fault, question, run, clear };
}
