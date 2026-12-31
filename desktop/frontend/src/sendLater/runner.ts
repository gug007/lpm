import { TerminalForegroundCommand } from "../../bridge/commands";
import { interactivePaneOutputAt } from "../components/InteractivePane";
import { buildTerminalPayload } from "../composerPayload";
import { typedMessage } from "../conversation/agentsTray";
import { openPanelEsc } from "../conversation/heldFromPanel";
import { sendWhenDue } from "../conversation/pending";
import { notePromptOrigin } from "../conversation/promptOrigin";
import { isSwitchingModel } from "../hooks/useAgentModelSwitch";
import { derivePaneStatus, paneAgentStatus } from "../hooks/usePaneStatus";
import { onStatusEntriesChange, projectStatusEntries } from "../projectStatusEntries";
import { useAppStore } from "../store/app";
import { recordMessage } from "../store/messageHistory";
import { onStopKey } from "../stopKeyEvent";
import { isWhenDone, markPromptSent, pauseQueue, setHold, setWaitsLeft, useSendLater, waitsOn, type AfterTab, type ScheduledPrompt, type SendLaterHold } from "../store/sendLater";
import { sendToTerminal, targetProject, terminalTarget, useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { todoSentIn } from "../todoTab";
import { announceMissed, announceSent } from "./announce";
import { enableCloseout } from "./closeout";
import { projectRootOf, readFreshChanges } from "./freshChanges";
import { inSendOrder, isQueued, queuedIn } from "./queue";
import { afterAllReadiness, afterReadiness, foregroundKind, readiness } from "./readiness";
import { watchQueuedTodos } from "./queuedTodos";
import { createClosedTabReconciler } from "./reconcile";
import { createSentLog } from "./sentLog";
import { createStopKeys } from "./stopKeys";
import { createStoppedLog } from "./stoppedLog";

// A terminal that refuses a prompt (a paste still going in, a session that
// ended) is tried again after this, doubling each time up to the cap.
const RETRY_MS = 3_000;
const RETRY_CAP_MS = 5 * 60_000;
// After this many refusals in a row the prompt shows as waiting on its terminal.
const AWAY_AFTER_FAILURES = 3;

function findTab(projectName: string, historyKey: string): TerminalTargetInfo | null {
  const targets = useTerminalTargets.getState().byProject[projectName];
  return targets?.find((t) => t.historyKey === historyKey) ?? null;
}

const findTarget = (item: ScheduledPrompt) => findTab(item.projectName, item.historyKey);

function paneAgentOf(projectName: string, terminalId: string) {
  return paneAgentStatus(derivePaneStatus(projectStatusEntries(projectName), Date.now()), terminalId);
}

// A tab a `lpm when-done` prompt waits on, as it is now, and its agent.
function watched(after: AfterTab) {
  const tab = findTab(after.projectName, after.historyKey);
  return { tab, agent: tab ? paneAgentOf(after.projectName, tab.id) : null };
}

// What a held prompt is looked at again for: a change in its own agent, or in
// one it waits on.
function agentsKey(item: ScheduledPrompt, target: TerminalTargetInfo): string {
  const own = paneAgentOf(item.projectName, target.id)?.state ?? "";
  const others = waitsOn(item).map((after) => {
    const { tab, agent } = watched(after);
    return tab ? (agent?.state ?? "") : "gone";
  });
  return [own, ...others].join("|");
}

function current(id: string): ScheduledPrompt | undefined {
  return useSendLater.getState().items.find((i) => i.id === id);
}

// Sends every due prompt into its terminal as soon as that terminal is ready for
// it. Runs in the main window only: that's where terminals take input, and a
// second runner would send everything twice.
export function startSendLaterRunner(): () => void {
  const inFlight = new Set<string>();
  const busyTerminals = new Set<string>();
  // Typed in already, waiting for the schedule to drop them: never typed again.
  const sent = new Set<string>();
  const sentLog = createSentLog();
  const stoppedLog = createStoppedLog();
  const stopKeys = createStopKeys();
  // Tabs whose queue is being held, until the schedule says it is.
  const pausing = new Set<string>();
  // Refused by its terminal: tried again after a growing pause.
  const retryAfter = new Map<string, number>();
  // Not ready yet: left alone until its time to look again, or until its
  // agent's state changes, whichever comes first. A turn ending sends what
  // waited on it at once; a hold with no time (a question, a problem) isn't
  // asked about again until something moves.
  const held = new Map<string, { until: number; agentState: string }>();
  const failures = new Map<string, number>();
  // By `lpm when-done` prompt, the tabs it waits on that were seen busy since it
  // was queued, and those that have finished: one that starts another turn while
  // the prompt waits for the rest isn't waited for again.
  const sawBusy = new Map<string, Set<string>>();
  const finished = new Map<string, Set<string>>();
  const reconcile = createClosedTabReconciler();
  let timer: number | null = null;
  let queued = false;
  let greeted = false;

  const arm = (at: number) => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    if (!Number.isFinite(at)) return;
    timer = window.setTimeout(() => {
      timer = null;
      pump();
    }, Math.max(250, at - Date.now()));
  };

  const pumpSoon = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      pump();
    });
  };

  const refused = (id: string, why?: SendLaterHold) => {
    const n = (failures.get(id) ?? 0) + 1;
    failures.set(id, n);
    retryAfter.set(id, Date.now() + Math.min(RETRY_MS * 2 ** (n - 1), RETRY_CAP_MS));
    if (why) setHold(id, why);
    else if (n >= AWAY_AFTER_FAILURES) setHold(id, "away");
  };

  const dropSent = (id: string) => {
    markPromptSent(id).catch(() => window.setTimeout(() => void markPromptSent(id).catch(() => {}), 5_000));
  };

  const noteProblems = (item: ScheduledPrompt) => {
    const target = findTarget(item);
    if (target) stoppedLog.note(item.projectName, item.historyKey, paneAgentOf(item.projectName, target.id));
    for (const after of waitsOn(item)) stoppedLog.note(after.projectName, after.historyKey, watched(after).agent);
  };

  const agentOf = (projectName: string, historyKey: string) => {
    const tab = findTab(projectName, historyKey);
    return tab ? paneAgentOf(projectName, tab.id) : undefined;
  };

  // A turn you stopped didn't finish: what was queued to follow it waits for you.
  const holdStopped = (items: readonly ScheduledPrompt[]) => {
    for (const historyKey of stopKeys.stopped(agentOf, Date.now())) {
      if (queuedIn(items, historyKey).every((item) => item.force || item.paused)) continue;
      pausing.add(historyKey);
      pauseQueue(historyKey).catch(() => {});
    }
    for (const historyKey of pausing) {
      if (queuedIn(items, historyKey).every((item) => item.force || item.paused)) pausing.delete(historyKey);
    }
  };

  const heldByStop = (item: ScheduledPrompt) => isQueued(item) && (!!item.paused || pausing.has(item.historyKey));

  const afterOf = (due: ScheduledPrompt) => {
    const busyOnce = sawBusy.get(due.id) ?? new Set<string>();
    const over = finished.get(due.id) ?? new Set<string>();
    sawBusy.set(due.id, busyOnce);
    finished.set(due.id, over);
    const waits = waitsOn(due)
      .filter((tab) => !over.has(tab.historyKey))
      .map((tab) => {
        const { tab: open, agent } = watched(tab);
        if (agent?.state === "working" || agent?.state === "needs-you") busyOnce.add(tab.historyKey);
        const readiness = afterReadiness({
          now: Date.now(),
          createdAt: due.createdAt,
          open: open !== null,
          agent,
          sawBusy: busyOnce.has(tab.historyKey),
          stoppedOnProblem: stoppedLog.stoppedSince(tab.historyKey, due.createdAt),
        });
        if (readiness.ready) over.add(tab.historyKey);
        return { tab, readiness };
      });
    return afterAllReadiness(waits);
  };

  const attempt = async (item: ScheduledPrompt, target: TerminalTargetInfo) => {
    inFlight.add(item.id);
    busyTerminals.add(item.historyKey);
    try {
      const foreground = foregroundKind(await TerminalForegroundCommand(target.id).catch(() => ""));
      const due = current(item.id);
      if (!due || due.state !== "due" || due.editing) return;
      if (isWhenDone(due)) noteProblems(due);
      if (due.after && !due.force) {
        const after = afterOf(due);
        setWaitsLeft(due.id, after.ready ? [] : after.left);
        if (!after.ready) {
          setHold(due.id, after.hold);
          held.set(due.id, { until: after.retryAt ?? Infinity, agentState: agentsKey(due, target) });
          return;
        }
      }
      holdStopped(useSendLater.getState().items);
      const outputAt = interactivePaneOutputAt(target.id);
      const agent = paneAgentOf(due.projectName, target.id);
      const verdict = readiness({
        now: Date.now(),
        force: due.force,
        forAgent: due.agent !== "",
        foreground,
        agent: agent?.state,
        quietMs: outputAt > 0 ? performance.now() - outputAt : Infinity,
        switchingModel: isSwitchingModel(target.id),
        panelOpen: openPanelEsc(target.id, due.agent) !== null,
        lastSentAt: sentLog.sentAt(due.historyKey),
        stoppedOnProblem: isWhenDone(due) && stoppedLog.stoppedSince(due.historyKey, due.createdAt),
        paused: heldByStop(due),
      });
      if (!verdict.ready) {
        setHold(due.id, verdict.hold);
        held.set(due.id, { until: verdict.retryAt ?? Infinity, agentState: agentsKey(due, target) });
        return;
      }
      const text = await readFreshChanges(due.text, projectRootOf(due.projectName));
      const payload = await buildTerminalPayload(target.id, text, due.images).catch(() => null);
      if (payload === null) {
        refused(due.id, "upload");
        return;
      }
      const still = current(item.id);
      if (!still || still.state !== "due" || still.editing) return;
      const send = () => sendToTerminal(still.projectName, target.id, payload);
      if (!(still.force ? send() : sendWhenDue(send))) {
        refused(still.id);
        return;
      }
      notePromptOrigin(still.projectName, target.id, payload, "later", still.kind);
      sent.add(still.id);
      if (still.todoId) todoSentIn(still.todoId, still.projectName, target.id, still.agent);
      failures.delete(still.id);
      setHold(still.id, null);
      sentLog.sent(still.projectName, still.historyKey, Date.now(), agent?.state);
      recordMessage({
        text: typedMessage(text),
        projectName: still.projectName,
        terminalId: still.historyKey,
        terminalLabel: target.label || still.terminalLabel,
        images: still.images,
        draftId: still.draftId,
      });
      announceSent(still, target);
      dropSent(still.id);
    } catch {
      refused(item.id);
    } finally {
      inFlight.delete(item.id);
      busyTerminals.delete(item.historyKey);
      pumpSoon();
    }
  };

  const pump = () => {
    const { items, sender } = useSendLater.getState();
    if (!sender) return arm(Infinity);
    const now = Date.now();
    const live = new Set(items.map((i) => i.id));
    for (const id of sent) if (!live.has(id)) sent.delete(id);
    for (const seen of [sawBusy, finished]) for (const id of seen.keys()) if (!live.has(id)) seen.delete(id);
    sentLog.look((projectName, historyKey) => agentOf(projectName, historyKey)?.state);
    stoppedLog.look(agentOf);
    holdStopped(items);
    for (const item of items) if (item.state === "due" && isWhenDone(item)) noteProblems(item);
    let soonest = reconcile(items, now);
    for (const item of inSendOrder(items)) {
      if (item.state !== "due" || item.editing || sent.has(item.id) || inFlight.has(item.id)) continue;
      if (busyTerminals.has(item.historyKey)) continue;
      const retry = retryAfter.get(item.id);
      if (retry !== undefined && retry > now) {
        soonest = Math.min(soonest, retry);
        continue;
      }
      retryAfter.delete(item.id);
      const target = findTarget(item);
      if (!target) {
        // Send now for a project not open this session opens it in the
        // background; the prompt follows once its terminal is back and ready.
        if (item.force && item.projectName !== GLOBAL_TERMINALS_KEY) {
          useAppStore.getState().markVisited(item.projectName);
        }
        setHold(item.id, "away");
        continue;
      }
      const wait = held.get(item.id);
      if (wait) {
        if (wait.until > now && wait.agentState === agentsKey(item, target)) {
          soonest = Math.min(soonest, wait.until);
          continue;
        }
        held.delete(item.id);
      }
      busyTerminals.add(item.historyKey);
      void attempt(item, target);
    }
    arm(soonest);
  };

  const greet = () => {
    if (greeted || !useSendLater.getState().loaded) return;
    greeted = true;
    announceMissed(useSendLater.getState().items, true);
  };

  const stops = [
    enableCloseout(),
    watchQueuedTodos(),
    useSendLater.subscribe((s, prev) => {
      if (s.items === prev.items && s.loaded === prev.loaded && s.sender === prev.sender) return;
      if (!greeted) greet();
      else if (s.items.some((i) => i.state === "missed" && prev.items.find((p) => p.id === i.id)?.state === "scheduled")) {
        announceMissed(s.items, false);
      }
      // Send now, an edit or a cancel: every waiting prompt is looked at afresh.
      held.clear();
      pumpSoon();
    }),
    onStatusEntriesChange(pumpSoon),
    onStopKey((terminalId) => {
      const project = targetProject(terminalId);
      const historyKey = terminalTarget(terminalId)?.historyKey;
      if (!project || !historyKey || paneAgentOf(project, terminalId)?.state !== "working") return;
      stopKeys.press(project, historyKey, Date.now());
    }),
    useTerminalTargets.subscribe((s, prev) => {
      if (s.byProject !== prev.byProject) pumpSoon();
    }),
  ];
  greet();
  pumpSoon();

  return () => {
    stops.forEach((stop) => stop());
    if (timer !== null) window.clearTimeout(timer);
  };
}
