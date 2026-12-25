import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { toast } from "../notifications/toast";
import { CheckActionPortConflict, RunAction, StopCommand } from "../../bridge/commands";
import type { TerminalViewHandle } from "../components/TerminalView";
import type { ActionInfo } from "../types";
import { substituteText } from "../components/project-detail/actionInputs";
import { substituteCommand } from "../components/project-detail/commandInputs";
import { confirmCommand } from "../components/project-detail/confirmCommand";
import { promptTextToSeed } from "../composerValue";
import { useAppStore } from "../store/app";
import type { ModelPick } from "../agentModelSwitch";
import { captureActionRun, frozenRun, type ActionRunCapture } from "./actionRunCapture";
import { actionRunKey, clearActionRun, markActionRun, setActionRunReopen } from "../store/actionRunMarks";
import { runState } from "../components/project-detail/runCardPlacement";
import { appTabSeed } from "../popup/appTab";
import { givenInputs, whenRunEnds, type PageRunResult } from "../popup/pageRun";
import type { OpenedTab } from "../tabClose/openedTab";
import { runBackgroundAction } from "./backgroundActionRun";

export interface UseProjectActionsOptions {
  projectName: string;
  terminalViewRef: RefObject<TerminalViewHandle | null>;
  onSwitchToTerminal: () => void;
  onCloseRunning?: () => void;
}

export interface ActionModalConfig<T> {
  action: ActionInfo | null;
  onCancel: () => void;
  onConfirm: T;
}

// A quick action's run, shown in its result card until closed.
export interface ShownRun {
  id: string;
  action: ActionInfo;
  run: ActionRunCapture;
  startedAt: number;
  runKey: string;
  // The answers it ran with, for running its failed tests with the same ones.
  inputValues: Record<string, string>;
  failedOnly?: string;
}

export interface ProjectActionsModals {
  confirm: ActionModalConfig<() => void> & {
    // What it is about to run, with the answers filled in.
    command: string;
  };
  inputs: {
    action: ActionInfo | null;
    // What the form starts with: the values a page gave.
    initial: Record<string, string> | null;
    onCancel: () => void;
    onSubmit: (values: Record<string, string>) => void;
  };
  running: {
    shown: ShownRun | null;
    onClose: () => void;
    onRunAgain: () => void;
    onStop: () => void;
    onRunFailed: (rerun: string) => void;
  };
}

export interface RunActionOpts {
  // Submitted into the action's terminal once its program is ready (e.g. an
  // initial task for an AI agent the action launches). A string is a text
  // prompt; an array is ordered paste parts (text runs and image paths).
  prompt?: string | string[];
  // A mobile client already ran the inputs + confirm gauntlet on the phone and
  // relayed the collected values, so run directly without re-prompting here.
  inputValues?: Record<string, string>;
  skipPrompts?: boolean;
  // Runs only the tests that failed, with the command their report gave in
  // place of the action's own. `inputValues` are the ones it ran with.
  failedOnly?: string;
  // Starts the agent the action launches on this model and level.
  launchModel?: ModelPick;
  // A scheduled job's run: stays on the project's fixed Claude account.
  fixedAccount?: boolean;
  // Run for someone else (a phone): its tab opens behind the one in view.
  background?: boolean;
  // Opens its terminal in this pane rather than the focused one.
  paneId?: string;
  // A page's `lpm.run`: values for the action's inputs, which go unasked.
  given?: Record<string, string>;
  // Hears how the run went: once it ends, once it starts in a terminal, or
  // that it was canceled.
  onDone?: (result: PageRunResult) => void;
  // Hears which tab the run opened, or that it opens none, as soon as that is
  // known: a run that asks for something first may still open one later.
  onTab?: (opened: OpenedTab) => void;
}

export interface UseProjectActionsResult {
  // The quick action still running, if any. Its card can stay up after it ends.
  runningAction: ActionInfo | null;
  handleRunAction: (action: ActionInfo, opts?: RunActionOpts) => void;
  modals: ProjectActionsModals;
}

const noSubscribe = () => () => {};

// `onDone` heard at most once, however the run ends.
function once(opts: RunActionOpts | undefined): RunActionOpts {
  const done = opts?.onDone;
  if (!done) return opts ?? {};
  let told = false;
  return {
    ...opts,
    onDone: (result) => {
      if (told) return;
      told = true;
      done(result);
    },
  };
}

function failedRun(shown: ShownRun): boolean {
  return runState(shown.run.snapshot().done) === "failed";
}

export function useProjectActions({
  projectName,
  terminalViewRef,
  onSwitchToTerminal,
  onCloseRunning,
}: UseProjectActionsOptions): UseProjectActionsResult {
  const [shown, setShown] = useState<ShownRun | null>(null);
  const shownRef = useRef<ShownRun | null>(null);
  shownRef.current = shown;
  const captureRef = useRef<ActionRunCapture | null>(null);
  // Failed runs whose cards were closed, by run key, so their buttons' marks
  // can bring the output back until the action runs again.
  const keptRef = useRef(new Map<string, ShownRun>());
  const [confirmAction, setConfirmAction] = useState<ActionInfo | null>(null);
  const [inputsAction, setInputsAction] = useState<ActionInfo | null>(null);
  const [inputsInitial, setInputsInitial] = useState<Record<string, string> | null>(null);
  const [pendingInputValues, setPendingInputValues] = useState<Record<string, string> | null>(null);
  // What the run was asked with (its prompt above all), kept while its inputs
  // or confirmation are up.
  const pendingOptsRef = useRef<RunActionOpts>({});

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const kept = keptRef.current;
    return () => {
      mountedRef.current = false;
      captureRef.current?.dispose();
      captureRef.current = null;
      for (const runKey of kept.keys()) setActionRunReopen(runKey, undefined);
      kept.clear();
    };
  }, []);

  // Actions stay disabled while a run is going, not for as long as its card is
  // up, and the button keeps how the run ended once the card has closed.
  const done = useSyncExternalStore(
    shown ? shown.run.subscribe : noSubscribe,
    () => shown?.run.snapshot().done ?? null,
  );
  useEffect(() => {
    if (!shown || !done || runState(done) === "stopped") return;
    markActionRun(shown.runKey, done.success, shown.run.snapshot().endedAt);
  }, [shown, done]);

  // A run that resolves after the view is gone has no card to feed.
  const showRun = (next: ShownRun | null) => {
    captureRef.current?.dispose();
    captureRef.current = null;
    if (!mountedRef.current) {
      next?.run.dispose();
      return;
    }
    captureRef.current = next?.run ?? null;
    setShown(next);
  };

  const forgetKept = (runKey: string) => {
    if (keptRef.current.delete(runKey)) setActionRunReopen(runKey, undefined);
  };

  // The card on screen is going away: a failure is kept for its mark to reopen.
  const putAwayShown = () => {
    const current = shownRef.current;
    if (!current || !failedRun(current) || captureRef.current !== current.run) return;
    captureRef.current = null;
    keptRef.current.set(current.runKey, { ...current, run: frozenRun(current.run) });
    setActionRunReopen(current.runKey, () => reopenKept(current.runKey));
  };

  const reopenKept = (runKey: string) => {
    const kept = keptRef.current.get(runKey);
    if (!kept) return;
    forgetKept(runKey);
    putAwayShown();
    showRun(kept);
  };

  const ensurePortFree = async (action: ActionInfo): Promise<boolean> => {
    if (!action.port?.length) return true;
    try {
      const conflicts = (await CheckActionPortConflict(projectName, action.name)) || [];
      if (conflicts.length === 0) return true;
      return await useAppStore
        .getState()
        .resolvePortConflicts(`Cannot run "${action.label}"`, conflicts, projectName);
    } catch (err) {
      toast.error(`Failed to run "${action.label}": ${err}`);
      return false;
    }
  };

  // A caller-supplied prompt (a duplicate's seeded task, a mobile run) wins
  // over the prompt saved on the action itself; input placeholders substitute
  // into the saved prompt the same way they do into cmd.
  const actionPrompt = (
    action: ActionInfo,
    inputValues: Record<string, string>,
    opts: RunActionOpts,
  ): string | string[] | undefined => {
    if (opts.prompt !== undefined) return opts.prompt;
    if (!action.prompt?.trim()) return undefined;
    return promptTextToSeed(substituteText(action.prompt, inputValues));
  };

  const executeAction = async (
    action: ActionInfo,
    inputValues: Record<string, string> = {},
    opts: RunActionOpts = {},
  ) => {
    setConfirmAction(null);
    setPendingInputValues(null);
    const done = opts.onDone;
    if (!(await ensurePortFree(action))) {
      done?.({ ok: false, error: "It didn't run: its port is in use." });
      opts.onTab?.({ error: `${action.label} didn't run: its port is in use` });
      return;
    }
    if (action.type === "terminal") {
      onSwitchToTerminal();
      try {
        // Route no-input terminals through the restore-aware RPC so the
        // backend can rewrite startCmd/resumeCmd; templated ones substitute
        // here and run ad-hoc.
        const templated = !!action.inputs?.length;
        const cmd = templated ? substituteCommand(action.cmd, inputValues) : action.cmd;
        const env =
          templated && action.env
            ? Object.fromEntries(
                Object.entries(action.env).map(([k, v]) => [k, substituteText(v, inputValues)]),
              )
            : undefined;
        const prompt = actionPrompt(action, inputValues, opts);
        const tab = await terminalViewRef.current?.createTerminalWithCmd(action.label, cmd, {
          ...(templated
            ? { cwd: action.cwd && substituteText(action.cwd, inputValues), env }
            : { configName: action.name }),
          actionName: action.name,
          reuse: action.reuse,
          emoji: action.emoji,
          color: action.color,
          prompt,
          launchModel: opts.launchModel,
          fixedAccount: opts.fixedAccount,
          background: opts.background,
          paneId: opts.paneId,
        });
        opts.onTab?.(tab ? { tab, cmd, prompted: !!prompt?.length } : { error: `${action.label} couldn't start in a terminal` });
        done?.({ ok: true });
      } catch (err) {
        toast.error(`${action.label}: ${err}`);
        opts.onTab?.({ error: `${action.label}: ${err}` });
        done?.({ ok: false, error: String(err) });
      }
      return;
    }
    opts.onTab?.({});
    if (action.type === "app") {
      onSwitchToTerminal();
      await terminalViewRef.current?.openAppTab(appTabSeed(action), opts.paneId);
      done?.({ ok: true });
      return;
    }
    if (action.type === "command") {
      onSwitchToTerminal();
      terminalViewRef.current?.sendCommandToActive(
        substituteCommand(action.cmd, inputValues),
      );
      done?.({ ok: true });
      return;
    }
    if (action.type === "background") {
      await runBackgroundAction(projectName, action, inputValues, done);
      return;
    }
    let capture: ActionRunCapture | null = null;
    // The page hears the run out even once its card has closed.
    let pageCapture: ActionRunCapture | null = null;
    const runKey = actionRunKey(projectName, action.name);
    clearActionRun(runKey);
    try {
      const runId = crypto.randomUUID();
      const startedAt = Date.now();
      capture = await captureActionRun(runId);
      if (done) pageCapture = await captureActionRun(runId);
      await RunAction(projectName, action.name, inputValues, runId, opts.failedOnly);
      putAwayShown();
      forgetKept(runKey);
      showRun({ id: runId, action, run: capture, startedAt, runKey, inputValues, failedOnly: opts.failedOnly });
      if (pageCapture && done) whenRunEnds(pageCapture, done);
    } catch (err) {
      capture?.dispose();
      pageCapture?.dispose();
      toast.error(`${action.label}: ${err}`);
      done?.({ ok: false, error: String(err) });
    }
  };

  // A page's run whose inputs or confirmation are going away unanswered.
  const cancelPending = () => {
    const pending = pendingOptsRef.current;
    pendingOptsRef.current = {};
    pending.onDone?.({ ok: false, canceled: true });
  };

  const handleRunAction = (action: ActionInfo, asked?: RunActionOpts) => {
    const opts = once(asked);
    if (opts.skipPrompts) {
      // Mobile already collected inputs + confirmed; run straight through.
      executeAction(action, opts.inputValues ?? {}, opts);
      return;
    }
    const given = opts.failedOnly
      ? { values: opts.inputValues ?? {}, complete: true }
      : action.inputs?.length
        ? givenInputs(action, opts.given ?? {})
        : { values: {}, complete: true };
    if (given.complete && !action.confirm) {
      executeAction(action, given.values, opts);
      return;
    }
    opts.onTab?.({});
    // One run asks at a time: this one takes the place of one waiting.
    if (inputsAction || confirmAction) cancelPending();
    pendingOptsRef.current = opts;
    if (given.complete) {
      setInputsAction(null);
      setPendingInputValues(action.inputs?.length ? given.values : null);
      setConfirmAction(action);
      return;
    }
    setConfirmAction(null);
    setInputsInitial(opts.given ? given.values : null);
    setInputsAction(action);
  };

  const handleInputsSubmit = (values: Record<string, string>) => {
    const action = inputsAction;
    if (!action) return;
    setInputsAction(null);
    if (action.confirm) {
      setPendingInputValues(values);
      setConfirmAction(action);
      return;
    }
    executeAction(action, values, pendingOptsRef.current);
  };

  return {
    runningAction: shown && !done ? shown.action : null,
    handleRunAction,
    modals: {
      confirm: {
        action: confirmAction,
        command: confirmAction
          ? (pendingOptsRef.current.failedOnly ?? confirmCommand(confirmAction, pendingInputValues ?? {}))
          : "",
        onCancel: () => {
          setConfirmAction(null);
          setPendingInputValues(null);
          cancelPending();
        },
        onConfirm: () => {
          if (confirmAction) executeAction(confirmAction, pendingInputValues ?? undefined, pendingOptsRef.current);
        },
      },
      inputs: {
        action: inputsAction,
        initial: inputsInitial,
        onCancel: () => {
          setInputsAction(null);
          cancelPending();
        },
        onSubmit: handleInputsSubmit,
      },
      running: {
        shown,
        onClose: () => {
          putAwayShown();
          showRun(null);
          onCloseRunning?.();
        },
        onRunAgain: () => {
          if (shown) handleRunAction(shown.action);
        },
        onStop: () => {
          if (!shown) return;
          const { label } = shown.action;
          void StopCommand(projectName, shown.id).catch((err) => toast.error(`Couldn't stop ${label}: ${String(err)}`));
        },
        onRunFailed: (rerun) => {
          if (shown) handleRunAction(shown.action, { failedOnly: rerun, inputValues: shown.inputValues });
        },
      },
    },
  };
}
