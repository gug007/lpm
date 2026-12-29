import { CARRY_ON } from "../conversation/notices";
import type { StoppedTab } from "../hooks/useSameLimitTabs";
import { toast } from "../notifications/toast";
import { plural } from "../projectArchive";
import {
  removePrompt,
  schedulePrompt,
  useSendLater,
  type NewScheduledPrompt,
  type ScheduledPrompt,
} from "../store/sendLater";
import type { TerminalTargetInfo } from "../store/terminalTargets";
import { cancelScheduled, scheduleWithUndo } from "./actions";
import { afterReset } from "./limitReset";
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

const carryOn = (projectName: string, target: TerminalTargetInfo, dueAt: number): NewScheduledPrompt => ({
  projectName,
  historyKey: target.historyKey,
  terminalLabel: target.label,
  agent: target.agent ?? "",
  text: CARRY_ON,
  images: {},
  // A bar can outlast the reset by a tick: a click then still counts.
  dueAt: Math.max(dueAt, Date.now() + 1000),
  kind: "limit",
  repeatMs: 0,
});

/** Tells the tab's agent to carry on at `dueAt`, once its limit has reset. */
export function continueAtReset(projectName: string, target: TerminalTargetInfo, dueAt: number): void {
  void scheduleWithUndo(carryOn(projectName, target, dueAt), null, "Couldn't schedule it");
}

/** The same in every tab one limit stopped. One Undo takes them all back; each
 *  has its own Cancel on its tab. */
export async function continueAllAtReset(tabs: readonly StoppedTab[]): Promise<void> {
  const results = await Promise.allSettled(
    tabs.map((tab) => schedulePrompt(carryOn(tab.projectName, tab.target, afterReset(tab.stop.resetsAt)))),
  );
  const set = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failed = results.find((r) => r.status === "rejected");
  if (failed) {
    toast.error(`Couldn't schedule ${plural(tabs.length - set.length, "agent")}: ${String(failed.reason)}`);
  }
  if (set.length === 0) return;
  const when = whenWords(Math.max(...set.map((item) => item.dueAt)), Date.now());
  toast.success(`${plural(set.length, "agent")} ${set.length === 1 ? "continues" : "continue"} ${when}`, {
    action: {
      label: "Undo",
      onClick: () => set.forEach((item) => void removePrompt(item.id).catch(() => {})),
    },
  });
}

/** For a conversation that went on another way: nothing is left to continue at
 *  the reset. A prompt someone wrote for it stays. */
export function dropContinueAtReset(projectName: string, historyKey: string): void {
  const waiting = useSendLater
    .getState()
    .items.find((item) => waitsForReset(item, projectName, historyKey) && item.text === CARRY_ON);
  if (waiting) void cancelScheduled(waiting);
}
