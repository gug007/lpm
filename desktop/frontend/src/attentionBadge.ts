import { SetAttentionBadge } from "../bridge/commands";
import { agentStateOf } from "./agentStatus";
import { effectiveLevel, nextMuteEnd, projectPolicy } from "./projectNotify";
import { byUrgency, foldByPane } from "./statusByPane";
import { useAppStore } from "./store/app";
import { useGlobalAgentStatus } from "./store/globalAgentStatus";
import { useSettingsStore } from "./store/settings";
import { timeoutAt } from "./timeoutAt";
import type { StatusEntry } from "./types";

const SETTLE_MS = 300;

/** The agents waiting on an answer across these status lists, counted a tab at
 *  a time as the sidebar lists them. */
export function waitingAgentCount(lists: (StatusEntry[] | undefined)[]): number {
  let count = 0;
  for (const entries of lists) {
    if (!entries?.length) continue;
    for (const { entry } of foldByPane([...entries].sort(byUrgency))) {
      if (agentStateOf(entry.value) === "needs-you") count++;
    }
  }
  return count;
}

/** Keeps the app icon's badge at the number of agents that need you, every
 *  project's and the global Terminals' alike, leaving out projects muted or
 *  set to Off on this computer. */
export function watchAttentionBadge(): () => void {
  let inputs: unknown[] = [];
  let sent: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unmuted: (() => void) | undefined;
  let liftsAt: number | null = null;

  const send = () => {
    timer = undefined;
    const { projects, removingNames } = useAppStore.getState();
    const { entries } = useGlobalAgentStatus.getState();
    const { appIconBadge, projectNotify } = useSettingsStore.getState();
    const now = Date.now();
    const heard = projects.filter(
      (p) => !removingNames.has(p.name) && effectiveLevel(projectPolicy(projectNotify, p.name, p.parentName), now) !== "off",
    );
    const count = appIconBadge !== false ? waitingAgentCount([...heard.map((p) => p.statusEntries), entries]) : 0;
    const lifts = nextMuteEnd(projectNotify, now);
    if (lifts !== liftsAt) {
      unmuted?.();
      liftsAt = lifts;
      unmuted =
        lifts === null
          ? undefined
          : timeoutAt(lifts + 50, () => {
              liftsAt = null;
              timer ??= setTimeout(send, 0);
            });
    }
    if (count === sent) return;
    sent = count;
    SetAttentionBadge(count).catch(() => {
      sent = null;
    });
  };

  const schedule = () => {
    const next = [
      useAppStore.getState().projects,
      useAppStore.getState().removingNames,
      useGlobalAgentStatus.getState().entries,
      useSettingsStore.getState().appIconBadge,
      useSettingsStore.getState().projectNotify,
    ];
    if (next.every((value, i) => value === inputs[i])) return;
    inputs = next;
    timer ??= setTimeout(send, SETTLE_MS);
  };

  schedule();
  const unsubscribe = [
    useAppStore.subscribe(schedule),
    useGlobalAgentStatus.subscribe(schedule),
    useSettingsStore.subscribe(schedule),
  ];
  return () => {
    clearTimeout(timer);
    unmuted?.();
    unsubscribe.forEach((stop) => stop());
  };
}
