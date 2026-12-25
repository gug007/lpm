import { CARRY_ON } from "../conversation/notices";
import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import type { TerminalTargetInfo } from "../store/terminalTargets";
import { cancelScheduled, scheduleWithUndo } from "./actions";
import { dayOffset, whenInSentence } from "./time";

/** "at 3:00 PM" today, "tomorrow 3:00 PM" after. */
export const whenWords = (at: number, now: number) =>
  `${dayOffset(at, now) === 0 ? "at " : ""}${whenInSentence(at, now)}`;

/** Whatever a tab has set for its limit's reset, from the board, the limit bar
 *  or the composer. One that missed its time no longer goes out by itself. */
export function waitsForReset(item: ScheduledPrompt, projectName: string, historyKey: string): boolean {
  return (
    item.kind === "limit" &&
    item.state !== "missed" &&
    item.projectName === projectName &&
    item.historyKey === historyKey
  );
}

/** Tells the tab's agent to carry on at `dueAt`, once its limit has reset. */
export function continueAtReset(projectName: string, target: TerminalTargetInfo, dueAt: number): void {
  void scheduleWithUndo(
    {
      projectName,
      historyKey: target.historyKey,
      terminalLabel: target.label,
      agent: target.agent ?? "",
      text: CARRY_ON,
      images: {},
      dueAt,
      kind: "limit",
      repeatMs: 0,
    },
    null,
    "Couldn't schedule it",
  );
}

/** For a conversation that went on another way: nothing is left to continue at
 *  the reset. A prompt someone wrote for it stays. */
export function dropContinueAtReset(projectName: string, historyKey: string): void {
  const waiting = useSendLater
    .getState()
    .items.find((item) => waitsForReset(item, projectName, historyKey) && item.text === CARRY_ON);
  if (waiting) void cancelScheduled(waiting);
}
