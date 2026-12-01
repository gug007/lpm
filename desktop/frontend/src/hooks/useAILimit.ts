import { useRef, useState } from "react";
import { agentLabel, aiLimitStop, autoRetry, type AIRetry, type AIRetryNote } from "../aiLimit";
import type { LimitStop } from "../claudeLimitStop";
import { getSettings } from "../store/settings";

export interface AILimit {
  // The limit the last run stopped at, while the window offers a way on.
  stop: LimitStop | null;
  // Who wrote the result after a stop, for the line under it.
  note: AIRetryNote | null;
  /** A run starts at the user's asking: what the last one left goes. */
  begin(): void;
  /** A run failed. A stop is kept to offer another account, or tried again as
   *  the settings say; returns whether it was one. */
  fail(err: unknown, rerun: (retry: AIRetry) => void): boolean;
  /** Tries the stopped run again the way the user picked. */
  retry(retry: AIRetry, rerun: (retry: AIRetry) => void): void;
  /** The run gave its result. */
  done(): void;
  /** Shows the stop again from the note, to pick another way on. */
  reopen(): void;
  dismiss(): void;
}

/** A window's AI runs that may stop at a Claude account's limit: the stop it
 *  shows, and the retries on another account or agent. `installed` is which
 *  agents the run's machine has. */
export function useAILimit(installed: Record<string, boolean>): AILimit {
  const [stop, setStop] = useState<LimitStop | null>(null);
  const [note, setNote] = useState<AIRetryNote | null>(null);
  const pending = useRef<AIRetryNote | null>(null);
  const autoTried = useRef(false);

  const again = (from: LimitStop, retry: AIRetry, rerun: (retry: AIRetry) => void) => {
    pending.current = { by: retry.by, onAccount: !!retry.account, stop: from };
    setStop(null);
    setNote(null);
    rerun(retry);
  };

  return {
    stop,
    note,
    begin: () => {
      setStop(null);
      setNote(null);
      pending.current = null;
      autoTried.current = false;
    },
    fail: (err, rerun) => {
      const hit = aiLimitStop(err);
      pending.current = null;
      if (!hit) return false;
      const { aiOnLimit, aiLimitFallback } = getSettings();
      const auto = autoTried.current ? null : autoRetry(hit, aiOnLimit, aiLimitFallback, installed, agentLabel);
      if (auto) {
        autoTried.current = true;
        again(hit, auto, rerun);
      } else {
        setStop(hit);
      }
      return true;
    },
    retry: (retry, rerun) => {
      if (stop) again(stop, retry, rerun);
    },
    done: () => {
      setNote(pending.current);
      pending.current = null;
    },
    reopen: () => {
      if (!note) return;
      setStop(note.stop);
      setNote(null);
    },
    dismiss: () => setStop(null),
  };
}
