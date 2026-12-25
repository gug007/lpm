import { cancelScheduled } from "../sendLater/actions";
import { waitsForReset, whenWords } from "../sendLater/limitContinue";
import { promptStatus } from "../sendLater/status";
import { useSendLater } from "../store/sendLater";

/** What a tab has set for its limit's reset: how to say it, and its way off.
 *  Null with nothing set. */
export function useLimitContinue(
  projectName: string,
  historyKey: string | undefined,
  now: number,
): { says: string; cancel: () => void } | null {
  const waiting = useSendLater((s) =>
    historyKey ? s.items.find((item) => waitsForReset(item, projectName, historyKey)) : undefined,
  );
  const hold = useSendLater((s) => (waiting ? s.holds[waiting.id] : undefined));
  if (!waiting) return null;
  return {
    says:
      waiting.state === "due" ? promptStatus(waiting, hold, now).title : `Continues ${whenWords(waiting.dueAt, now)}`,
    cancel: () => void cancelScheduled(waiting),
  };
}
