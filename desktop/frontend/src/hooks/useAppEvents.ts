import { useEffect, useRef } from "react";
import { toast } from "../notifications/toast";
import { EventsOn } from "../../bridge/runtime";
import {
  AnswerTabRequest,
  RemoteSetAgentOptions,
  RemoteTakeRestoreRequests,
  RemoteTakeRunActions,
} from "../../bridge/commands";
import { checkForUpdates } from "../checkForUpdates";
import { starOnGithub } from "../githubStarred";
import { agentOptionsForRemote, type RemoteTabRequest } from "../remoteAgentTabs";
import { subscribeAgentModelCatalog } from "../agentModelCatalog";
import { loadAgentModels } from "../agentModelCatalogLoad";
import { type RemoteTerminalOp, useAppStore } from "../store/app";
import { useAutomationOpen, type AutomationEditSpot } from "../store/automationOpen";
import { showSendToFailed, type SendToFailed } from "../sendToFailed";
import { applyRemoteDraft, noteUnsentElsewhere } from "../store/composerDrafts";
import { terminalTarget } from "../store/terminalTargets";
import { closeTabAsked, type CloseTabRequest } from "../tabClose/request";
import { answerWhenDone, type WhenDoneRequest } from "../sendLater/whenDoneRequest";
import { reportWindowReady } from "../windowReady";
import { onFocusMainTerminal } from "../windowFocus";
import { revealTerminal } from "../revealTerminal";
import { openKeptQuickTerminal, QUICK_TERMINAL_KEPT } from "../keptQuickTerminal";
import { type RemoteRunTask, runRemoteTask } from "./remoteRunTask";
import { useReplacedEditsEvents } from "./useReplacedEditsEvents";
import { unusedTaskPrompt } from "../unusedPrompt";
import type { SpawnTask } from "../types";
import { useAccountsStore } from "../store/accounts";
import { useClaudePoolStore } from "../store/claudePool";
import { useCodexAccountsStore } from "../store/codexAccounts";
import { getSettings, useSettingsStore } from "../store/settings";
import { applySettingsOutsideStore } from "../settingsEffects";
import { useTalkStore } from "../store/talk";
import { fullTalkPlan, type TalkPlan } from "../talk/plan";
import { runTalkPlan } from "../talk/run";
import { todoLeftTab } from "../todoTab";
import { runTodoTabRequest, type TodoTabRequest } from "../todoTabSend";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { announceJobResult } from "../jobResultToast";
import { isPeerName, peerSlugOf, stripMarker } from "../peer/markers";
import { peerAlias, usePeerState, type PeerClient } from "../peer/usePeerState";

// A project as a toast names it: as the sidebar does, and a paired machine's
// with where.
function projectPhrase(name: string, peers: PeerClient[]): string {
  const label = shownName(name);
  if (!isPeerName(name)) return label;
  return `${label} on ${peerAlias(peers, peerSlugOf(name) ?? "")}`;
}

function shownName(name: string): string {
  return displayNameForProjectName(name, useAppStore.getState().projects);
}

// The app-wide Automations page, on the job a toast is about.
function openAutomationPage(id: string, project: string | null, edit?: AutomationEditSpot) {
  useAutomationOpen.getState().open({ id, project, host: null, edit });
  useAppStore.getState().setView("scheduled");
}

// Events safe to handle in every window — they don't reach into
// main-window-only state (selection, settings view, modals). The main window
// passes `openAutomation` so a toast can take the user to the job.
export function useAmbientAppEvents(
  openAutomation?: (id: string, project: string | null, edit?: AutomationEditSpot) => void,
): void {
  const { state: peerState } = usePeerState();
  const peersRef = useRef(peerState.peers);
  peersRef.current = peerState.peers;
  useReplacedEditsEvents(peerState.peers);
  useEffect(() => {
    const cancelSyncError = EventsOn("sync-error", (msg: string) => {
      toast.error(`Sync push failed: ${msg}`);
    });

    // A scheduled job finished a run. Only the outcomes worth interrupting for
    // get a toast — quiet days and skipped runs stay silent.
    const cancelJobStatus = EventsOn(
      "job-status",
      (payload: {
        project: string;
        jobId: string;
        label?: string;
        result: string;
        copy?: string;
        detail?: string;
        manual?: boolean;
        notify?: boolean;
        checksFailed?: boolean;
      }) => {
        if (!payload?.result) return;
        // A quiet run that found nothing stays silent unless someone pressed
        // Run now and is waiting to hear it finished; a job that sends its
        // results elsewhere stays silent here.
        if (payload.result === "quiet" ? !payload.manual : payload.notify === false) return;
        const inProject = !!payload.project && !!stripMarker(payload.project);
        // Outcomes of a run inside a project need the project to make sense;
        // only a question can come from an app-wide automation.
        if (!inProject && payload.result !== "asked" && payload.result !== "quiet") return;
        announceJobResult(
          {
            jobId: payload.jobId,
            name: payload.label || payload.jobId,
            result: payload.result,
            project: inProject ? projectPhrase(payload.project, peersRef.current) : "",
            projectKey: payload.project,
            copy: payload.copy ? projectPhrase(payload.copy, peersRef.current) : undefined,
            detail: payload.detail,
            manual: payload.manual,
            checksFailed: payload.checksFailed,
          },
          openAutomation,
        );
      },
    );

    // A job's results couldn't reach an outside destination — say so here, or
    // the message it carried would vanish without a word.
    const cancelSendToFailed = EventsOn(
      "send-to-failed",
      (payload: SendToFailed) => {
        if (payload) {
          showSendToFailed(
            payload,
            (slug) => peerAlias(peersRef.current, slug),
            openAutomation && ((id, project) => openAutomation(id, project, "sendTo")),
          );
        }
      },
    );

    // A synced folder stopped on something it cannot get past on its own — a branch
    // carrying the user's commits, an ignored file that would be overwritten.
    const cancelFollowPaused = EventsOn(
      "follow-paused",
      (payload: { project: string; reason: string }) => {
        if (!payload?.project) return;
        toast.error(`Sync paused — ${shownName(payload.project)}`, {
          description: payload.reason,
          duration: 15000,
        });
      },
    );

    const reloadSettings = () =>
      useSettingsStore
        .getState()
        .hydrate()
        .then(() => applySettingsOutsideStore(getSettings()));
    // A paired Mac changed some of this machine's settings on disk.
    const cancelPeerSettings = EventsOn("peer-settings-changed", () => void reloadSettings());
    // An imported file brought settings and Claude and Codex accounts.
    const cancelImported = EventsOn("config-imported", () => {
      void reloadSettings();
      void useAccountsStore.getState().hydrate();
      void useClaudePoolStore.getState().hydrate();
      void useCodexAccountsStore.getState().load(null);
    });

    return () => {
      if (typeof cancelSyncError === "function") cancelSyncError();
      if (typeof cancelJobStatus === "function") cancelJobStatus();
      if (typeof cancelSendToFailed === "function") cancelSendToFailed();
      if (typeof cancelFollowPaused === "function") cancelFollowPaused();
      if (typeof cancelPeerSettings === "function") cancelPeerSettings();
      if (typeof cancelImported === "function") cancelImported();
    };
  }, []);
}

// Main-window only — these events drive navigation and selection that
// only the main shell renders; firing them in a detached window would
// silently mutate store fields nothing reads.
export function useAppEvents(): void {
  useAmbientAppEvents(openAutomationPage);
  useEffect(() => {
    const {
      selectProject,
      setView,
      setUsageOpen,
      setSupportOpen,
      connectPhone,
      addProject,
      triggerRemoteAction,
      triggerRemoteTerminalOp,
      markVisited,
      focusProjectTerminal,
      openProjectDetailView,
    } = useAppStore.getState();

    const cancelDock = EventsOn("dock-project-selected", (name: string) => {
      selectProject(name);
    });
    // The mobile app asks to run an action / open a terminal. Requests are
    // queued in Rust and pulled here (the event is just a wake-up), so one that
    // arrives before this listener mounts is drained on mount instead of lost.
    // Each request activates the target project and parks for its ProjectDetail
    // to execute (only the mounted view owns the terminal tree).
    const drainRemoteActions = async () => {
      const pending: Array<
        {
          project?: string;
          action?: string | null;
          inputValues?: Record<string, string>;
          confirmed?: boolean;
          // A plan a phone's Talk sheet approved (PROTOCOL.md "Talk").
          talk?: TalkPlan;
          // A to-do for a tab that's open, from a phone or `lpm todo run --tab`.
          todoTab?: TodoTabRequest;
        } & RemoteTabRequest
      > = (await RemoteTakeRunActions().catch(() => [])) ?? [];
      for (const req of pending) {
        if (req?.talk) void runTalkPlan(fullTalkPlan(req.talk)).then((end) => end.done || !end.error || toast.error(end.error));
        else if (req?.todoTab) void runTodoTabRequest(req.todoTab);
        else if (req?.project)
          triggerRemoteAction(req.project, req.action ?? null, req.inputValues, req.confirmed, {
            agent: req.agent,
            resume: req.resume,
            prompt: req.prompt,
            typed: req.typed,
          });
      }
    };
    const cancelRemoteAction = EventsOn("remote-run-action", () => {
      void drainRemoteActions();
    });
    void drainRemoteActions();
    // What a phone's New Tab sheet may start: this computer's agents and the
    // models their CLIs list, sent again whenever a list changes.
    const reportAgentOptions = () => void RemoteSetAgentOptions(agentOptionsForRemote()).catch(() => {});
    reportAgentOptions();
    const cancelAgentModels = subscribeAgentModelCatalog(reportAgentOptions);
    loadAgentModels();
    // The mobile app duplicated a project (Rust already created the copy) and wants
    // to run a task in it. Running a task is frontend-owned — the copy's mounted
    // ProjectDetail types the command + seeds the AI prompt — so queue it into
    // spawnTasks and mount the copy, exactly like bulkDuplicate does.
    const cancelRemoteRunTask = EventsOn("remote-run-task", (payload: RemoteRunTask) => {
      if (payload) void runRemoteTask(payload);
    });
    // A phone or a paired Mac asks to close / rename / pin / reorder a tab, or
    // to give it back its conversation title; the project's ProjectDetail
    // resolves it against its live tab tree and runs it. reorder carries the
    // full new id `order`; the others address a single `id`.
    // A phone's Show on <computer>: Rust brought the window forward; this puts
    // the tab on screen.
    const cancelReveal = EventsOn("remote-reveal-terminal", (payload: { project?: string; id?: string }) => {
      if (payload?.project && payload?.id) void revealTerminal(payload.project, payload.id);
    });
    // The quick terminal's shell, kept as a tab here.
    const cancelKept = EventsOn(QUICK_TERMINAL_KEPT, openKeptQuickTerminal);
    const cancelRemoteTermOp = EventsOn(
      "remote-terminal-op",
      (payload: {
        project: string;
        op: RemoteTerminalOp;
        id: string;
        label?: string;
        emoji?: string | null;
        order?: string[];
        account?: string | null;
        at?: string | null;
      }) => {
        const ok = payload?.op === "reorder" ? !!payload.order?.length : !!payload?.id;
        if (payload?.project && payload?.op && ok) {
          triggerRemoteTerminalOp(
            payload.project,
            payload.op,
            payload.id,
            payload.label ?? "",
            payload.order ?? [],
            payload.emoji ?? undefined,
            payload.account ?? undefined,
            payload.at ?? undefined,
          );
        }
      },
    );
    // `lpm close`, waiting to hear whether the tab closed.
    const cancelCloseTab = EventsOn("close-tab-request", (asked: CloseTabRequest & { request: number }) => {
      closeTabAsked(asked)
        .then((answer) => AnswerTabRequest(asked.request, answer))
        .catch(() => {});
    });
    // `lpm when-done`, waiting to hear whether its prompt was queued.
    const cancelWhenDone = EventsOn("when-done-request", (asked: WhenDoneRequest & { request: number }) => {
      answerWhenDone(asked)
        .then((answer) => AnswerTabRequest(asked.request, answer))
        .catch(() => {});
    });
    // `lpm duplicate` or a phone, waiting to hear whether its copies' task can use
    // the prompt it came with.
    const cancelUnusedPrompt = EventsOn(
      "unused-prompt-request",
      ({ project, task, request }: { project: string; task: SpawnTask; request: number }) => {
        unusedTaskPrompt(project, task)
          .then((warning) => AnswerTabRequest(request, { warning }))
          .catch(() => {});
      },
    );
    const cancelUnsent = EventsOn(
      "terminal-unsent-text",
      ({ id, from, unsent }: { id: string; from: string; unsent: boolean }) => noteUnsentElsewhere(id, from, unsent),
    );
    // A phone or a paired Mac asked for the tabs of a project not shown since
    // launch: mount it off screen so its saved tabs come back. Asks made before
    // this listener was up are waiting in Rust.
    const cancelRestoreProject = EventsOn("remote-restore-project", (project: string) => {
      if (typeof project === "string" && project) markVisited(project);
    });
    void RemoteTakeRestoreRequests()
      .then((projects: string[] | null) => projects?.forEach((project) => markVisited(project)))
      .catch(() => {});
    // The phone typed into a terminal's composer. Mirror it into the matching
    // terminal's draft (and its mounted composer, if any).
    const cancelComposerDraft = EventsOn(
      "remote-composer-draft",
      (payload: { id: string; text: string; rev: number }) => {
        if (payload?.id !== undefined && typeof payload.text === "string") {
          const freed = applyRemoteDraft(payload.id, payload.text, terminalTarget(payload.id)?.historyKey);
          if (freed) todoLeftTab(freed, payload.id);
        }
      },
    );
    const cancelNavView = EventsOn("navigate-main-view", (view: string) => {
      // Usage is an overlay rather than a main-area view (a detached window asks
      // for it via FocusMainWindow("usage")), so route it to the modal.
      if (view === "usage") {
        setUsageOpen(true);
        return;
      }
      // Talk is a panel over the app: a detached window's Talk button asks
      // for it here.
      if (view === "talk") {
        useTalkStore.getState().open();
        return;
      }
      // Support runs its agent in a terminal this window owns.
      if (view === "support") {
        setSupportOpen(true);
        return;
      }
      // "mobile" is the Add a project picker's Phone screen, not a view.
      if (view === "mobile") {
        connectPhone();
        return;
      }
      setView(view as Parameters<typeof setView>[0]);
    });
    // `lpm automations open`: a project's automation opens in that project's
    // Automations tab; one with no project, or an SSH project's (no tab), on
    // the app-wide page.
    const cancelOpenAutomation = EventsOn(
      "open-automation",
      (payload: { id: string; project?: string | null }) => {
        if (!payload?.id) return;
        const project = payload.project ?? null;
        const inTab =
          project !== null &&
          useAppStore.getState().projects.some((p) => p.name === project && !p.isRemote);
        useAutomationOpen.getState().open({
          id: payload.id,
          project,
          host: inTab ? project : null,
        });
        if (inTab) openProjectDetailView(project, "automations");
        else setView("scheduled");
      },
    );
    const cancelNewProject = EventsOn("open-new-project", () => {
      addProject();
    });
    const cancelSettings = EventsOn("menu-open-settings", () => {
      setView("settings");
    });
    const cancelPRInstr = EventsOn("navigate-pr-instructions", () => {
      setView("pr-instructions");
    });
    const cancelFeedback = EventsOn("menu-open-feedback", () => {
      setSupportOpen(true);
    });
    const cancelStar = EventsOn("menu-star-github", starOnGithub);
    const cancelCheckUpdates = EventsOn("menu-check-updates", () => void checkForUpdates());
    const cancelFocusTerminal = onFocusMainTerminal(({ projectName, terminalId }) =>
      focusProjectTerminal(projectName, terminalId),
    );

    // A job that found work while the app window was closed parked its task in
    // Rust. Now that the main window (and the remote-run-task listener above)
    // exists, drain those parked tasks so each mounts its copy and runs. Safe to
    // call unconditionally — it's a no-op when nothing is parked.
    const stopReporting = reportWindowReady();

    return () => {
      stopReporting();
      if (typeof cancelDock === "function") cancelDock();
      if (typeof cancelRemoteAction === "function") cancelRemoteAction();
      cancelAgentModels();
      if (typeof cancelRemoteRunTask === "function") cancelRemoteRunTask();
      if (typeof cancelRemoteTermOp === "function") cancelRemoteTermOp();
      if (typeof cancelReveal === "function") cancelReveal();
      if (typeof cancelKept === "function") cancelKept();
      if (typeof cancelCloseTab === "function") cancelCloseTab();
      if (typeof cancelWhenDone === "function") cancelWhenDone();
      if (typeof cancelUnusedPrompt === "function") cancelUnusedPrompt();
      if (typeof cancelUnsent === "function") cancelUnsent();
      if (typeof cancelRestoreProject === "function") cancelRestoreProject();
      if (typeof cancelComposerDraft === "function") cancelComposerDraft();
      if (typeof cancelNavView === "function") cancelNavView();
      if (typeof cancelOpenAutomation === "function") cancelOpenAutomation();
      if (typeof cancelNewProject === "function") cancelNewProject();
      if (typeof cancelSettings === "function") cancelSettings();
      if (typeof cancelPRInstr === "function") cancelPRInstr();
      if (typeof cancelFeedback === "function") cancelFeedback();
      if (typeof cancelStar === "function") cancelStar();
      if (typeof cancelCheckUpdates === "function") cancelCheckUpdates();
      cancelFocusTerminal();
    };
  }, []);
}
