import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { toast } from "../../../notifications/toast";
import { Modal } from "../../ui/Modal";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { VideoLink } from "../../ui/VideoLink";
import { InputComposer } from "../../InputComposer";
import { EmojiSlotButton } from "../../EmojiPickerButton";
import { displayNameForProjectName } from "../../ProjectNameDisplay";
import { ClockIcon, XIcon } from "../../icons";
import { RowModelSelect } from "./RowModelSelect";
import { RunKindPicker } from "./RunKindPicker";
import { JobActionField } from "./JobActionField";
import { JobCommandInput } from "./JobCommandInput";
import { useJobDefaultAgent } from "./useJobDefaultAgent";
import { useMissingAgents } from "./useMissingAgents";
import { useEventForge } from "./useEventForge";
import { MissingAgentNote } from "./MissingAgentNote";
import { JobScopeRow } from "./JobScopeRow";
import { SendToConnectModal } from "./SendToConnectModal";
import { RemoveCopiesCheckbox } from "./RemoveCopiesCheckbox";
import { JobAccountDialogs, type JobAccountDialog } from "./JobAccountDialogs";
import type { ConnectIntent } from "../../../sendToConnectors";
import type { AutomationEditSpot } from "../../../store/automationOpen";
import { JobFrequencyCard } from "./JobFrequencyCard";
import { JobCheckField } from "./JobCheckField";
import { CheckAIModal } from "./CheckAIModal";
import { JobEditorFooter } from "./JobEditorFooter";
import { removeJob } from "../../../jobsConfig";
import { useJobHost } from "./useJobHost";
import { useJobSkills } from "./useJobSkills";
import { useJobComputer } from "./useJobComputer";
import { listedMachines } from "../../../jobsMachines";
import { saveJobDraft, scopeProject } from "../../../jobsSave";
import { afterJobSaved, isOff } from "../../../jobSaved";
import { readJobDraft } from "../../../jobDuplicate";
import {
  defaultJobDraft,
  jobScopePhrase,
  validateJobDraft,
  type JobDraft,
  type JobInfo,
} from "../../../jobsFormat";
import { validateDraftSchedule } from "../../../jobsScheduleDraft";
import { EMPTY_COMPOSER, type ComposerValue } from "../../../composerValue";
import { checkTask } from "../../../jobsCheckAI";
import { findActionByPath } from "../../../actionTree";
import { actionsReadable, missingAction } from "../../../jobRunProblems";
import { detectAICLI } from "../../../slashCommands";
import { isDuplicate, type ActionInfo } from "../../../types";
import { useDiscardGuard } from "../../../hooks/useDiscardGuard";
import { useAppStore } from "../../../store/app";
import { useCommandsOpen } from "../../../store/commandsOpen";
import { okToAutomateOn } from "../../../store/orgAccountQuestion";
import { matchesChord } from "../../../keys";
import { JOBS_VIDEO_LENGTH, JOBS_VIDEO_URL } from "../../../jobsVideo";
import { isImeComposing } from "../../../imeComposing";

interface JobEditorModalProps {
  open: boolean;
  projects: string[];
  actionsFor: (project: string) => ActionInfo[];
  // Ids of the jobs currently visible for a project (null = across every
  // project) — a new job's id must not shadow one declared in another config
  // layer, or it would silently inherit that job's run history.
  knownIds?: (project: string | null) => string[];
  // null = create a new job; otherwise edit that project's job (its body is
  // read from the layer that defines it on open).
  editing: { project: string; job: JobInfo } | null;
  // Which of the job's settings to open it at.
  startAt?: AutomationEditSpot;
  // The job being edited has a run alive, so its copies have to stay.
  running?: boolean;
  // The project a new job starts scoped to; absent = no project picked yet.
  newProject?: string;
  // The paired computer a new job is for; absent = this one, or its project's.
  newHost?: string;
  // What a new job starts filled in with. The same object until it closes.
  newDraft?: Partial<JobDraft>;
  onClose: () => void;
  onSaved: () => void;
}

// Same prompt content — `pending` (an image still saving) aside.
function samePrompt(a: ComposerValue, b: ComposerValue): boolean {
  return (
    a.text === b.text &&
    a.images.length === b.images.length &&
    a.images.every(
      (im, i) => im.token === b.images[i].token && im.path === b.images[i].path,
    )
  );
}

export function JobEditorModal({
  open,
  projects,
  actionsFor,
  knownIds,
  editing,
  startAt,
  running = false,
  newProject,
  newHost,
  newDraft,
  onClose,
  onSaved,
}: JobEditorModalProps) {
  const isEditing = editing !== null;
  const [draft, setDraft] = useState<JobDraft>(defaultJobDraft);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteCopies, setDeleteCopies] = useState(false);
  const [checkAIOpen, setCheckAIOpen] = useState(false);
  // The outside service being linked (or given another chat) from the editor.
  const [connecting, setConnecting] = useState<{ service: string; intent: ConnectIntent } | null>(
    null,
  );
  const [accountDialog, setAccountDialog] = useState<JobAccountDialog>(null);
  // Whether the user has edited anything yet — the "what's missing" hint
  // stays quiet on a new automation nobody has started on.
  const [touched, setTouched] = useState(false);
  // The composer is uncontrolled (its defaultValue is a mount-only seed), so it
  // is remounted whenever the draft is replaced wholesale — on open, and again
  // when an edited job's body arrives from disk.
  const [composerSession, setComposerSession] = useState(0);
  // Whether saving turns on one that is off.
  const [turnOn, setTurnOn] = useState(false);
  // How many times the event's rows asked for the Runs in menu.
  const [pickProject, setPickProject] = useState(0);
  const nameRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<ComposerValue>(draft.prompt);
  // The Claude account the saved automation runs on, if it has its own.
  const savedAccountRef = useRef<string | null>(null);
  // What the saved automation runs, and where.
  const [saved, setSaved] = useState<JobDraft | null>(null);

  const source = editing?.job.source ?? "project";
  // The machine the job runs on; its projects are the only ones it can name.
  const machine = useJobHost(open, editing, newProject, newHost);
  const computer = useJobComputer(draft.machines, machine);
  const { dateZone } = computer;
  // The scope picker holds the projects the job runs in — for a new job and for
  // one being edited alike; empty = standalone. Exactly one project unlocks the
  // project-scoped features.
  const runProject = scopeProject(draft);
  // A standalone job runs in the home folder, so there is no project to copy.
  const canDuplicate = draft.targets.length > 0 || draft.everyProject;
  const storeProjects = useAppStore((s) => s.projects);
  const actionProject = storeProjects.find((p) => p.name === runProject);
  const actions = actionProject && actionsReadable(actionProject) ? actionsFor(actionProject.name) : null;
  // Projects picked together are on one site, or the first one's is asked.
  const forge = useEventForge(open, draft, computer, storeProjects.find((p) => p.name === draft.targets[0]));
  // A terminal action that starts an agent CLI can be handed a prompt to work on.
  const selectedAction = findActionByPath(actions ?? [], draft.action);
  const actionAgent =
    selectedAction?.type === "terminal" ? detectAICLI(selectedAction.cmd) : null;
  const actionLaunchesAgent = actionAgent !== null;
  const defaultAgent = useJobDefaultAgent(open, machine, draft.machines);
  const missingAgents = useMissingAgents(open, computer);
  const runsWith = draft.agent || defaultAgent;
  const runsClaude = (runsWith || "claude") === "claude";
  // AI-edit runs in the project the job runs in; a standalone or multi-project
  // job has no single root, so it gets a plain prompt field.
  // "Refine with AI" and prompt history both only need *a* project context — the
  // AI rewrites the prompt text and history can widen to every project. Before
  // one is picked (a new, standalone job) fall back to any local project so both
  // stay available; they retarget to the chosen project once one is selected.
  const contextProject =
    runProject ?? storeProjects.find((p) => !p.isRemote)?.name;
  const aiCwd = storeProjects.find((p) => p.name === contextProject)?.root;
  const composerHistory = contextProject
    ? {
        terminalId: contextProject,
        projectName: contextProject,
        terminalLabel: displayNameForProjectName(contextProject, storeProjects),
      }
    : undefined;
  // Memory sessions belong to one project, so the button needs exactly one in
  // scope — a standalone run has no project for the agent to save under.
  const memoryFor = (agent: string | null) =>
    runProject ? { project: runProject, agent } : undefined;
  const skillsIn = runProject ?? projects.find(machine.onHost);
  // An older lpm there would hand the agent the name as it is.
  const fillsSkills = !machine.host || machine.peer?.supportsJobSkills === true;
  const skillCommands = useJobSkills(open && !loading && fillsSkills, runProject, skillsIn);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setCheckAIOpen(false);
    setConnecting(null);
    setAccountDialog(null);
    savedAccountRef.current = null;
    setSaved(null);
    setSaving(false);
    setTouched(false);
    setPickProject(0);
    setTurnOn(false);
    setComposerSession((n) => n + 1);
    if (!editing) {
      setDraft({ ...defaultJobDraft(), ...(newProject ? { targets: [newProject] } : {}), ...newDraft });
      setLoading(false);
      if (startAt !== "runsIn") setTimeout(() => nameRef.current?.focus(), 50);
      return;
    }
    setLoading(true);
    let cancelled = false;
    readJobDraft(editing.project, editing.job)
      .then((next) => {
        if (cancelled) return;
        savedAccountRef.current = next.claudeAccount;
        setDraft(next);
        setSaved(next);
        setComposerSession((n) => n + 1);
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(`Couldn't open this automation: ${err instanceof Error ? err.message : String(err)}`);
        onClose();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // The saved automation, not the object naming it: a redraw that hands over
    // a new one for the same automation mustn't reload it over the edits.
  }, [open, editing?.project, editing?.job.source, editing?.job.id, newProject, newDraft]);

  // A new job runs where it's saved until other computers are picked.
  useEffect(() => {
    if (!open || editing || !machine.hostId) return;
    setDraft((d) => (d.machines.length > 0 ? d : { ...d, machines: [machine.hostId] }));
  }, [open, editing, machine.hostId]);

  const patch = (values: Partial<JobDraft>) => {
    setTouched(true);
    setDraft((prev) => ({ ...prev, ...values }));
  };

  // A new job is saved on the first computer it runs on that this one can
  // reach, else here; its projects are that computer's, so they go with it.
  const setMachines = (next: string[]) => {
    patch({ machines: next });
    if (editing) return;
    const first = machine.choices.find((c) => c.id === listedMachines(next)[0]);
    const host = first?.slug && first.connected ? first.slug : undefined;
    if (host !== machine.host) {
      machine.setHost(host);
      set("targets", []);
    }
  };

  const set = <K extends keyof JobDraft>(key: K, value: JobDraft[K]) => {
    patch({ [key]: value } as Partial<JobDraft>);
  };

  // Mirrors the prompt for setPrompt to compare against. Written during render so
  // it is already current when the freshly mounted composer reports its seed.
  promptRef.current = draft.prompt;

  // The composer reports its value once on mount (the seed it was given) and
  // again whenever an image save starts or finishes — neither is a user edit, so
  // only a changed prompt marks the draft touched.
  const setPrompt = (value: ComposerValue) => {
    const prev = promptRef.current;
    promptRef.current = value;
    if (samePrompt(prev, value)) {
      if (prev.pending === value.pending) return;
    } else {
      setTouched(true);
    }
    setDraft((d) => ({ ...d, prompt: value }));
  };

  // An action saved for several projects keeps running in them until its scope
  // or the action changes: the editor itself only offers one project's actions.
  const sharedAction =
    saved?.runMode === "action" &&
    saved.action === draft.action &&
    (saved.everyProject || saved.targets.length > 1) &&
    saved.everyProject === draft.everyProject &&
    saved.targets.join("\n") === draft.targets.join("\n")
      ? draft.action
      : null;
  const missing = missingAction(draft, actions);
  const scheduleProblem = useMemo(() => validateDraftSchedule(draft, new Date(), dateZone), [draft, dateZone]);
  const facts = { defaultAgent, actions, keepsSharedAction: sharedAction !== null };
  const validationError = validateJobDraft(draft, facts, dateZone);
  // Saving mid-save would write a prompt whose image isn't on disk yet.
  const imagesPending = draft.prompt.pending;
  const canSave =
    validationError === null && !loading && !saving && !imagesPending;

  const save = async () => {
    if (!canSave) return;
    // The shared layer of a paired machine is written through it, by builds
    // that take that.
    if (machine.peer && !machine.peer.supportsHostJobs && (!runProject || source === "global")) {
      toast.error(
        `Update lpm on ${machine.peer.alias || machine.peer.host} to save an automation that runs in more than one of its projects, or in none.`,
      );
      return;
    }
    if (draft.runMode === "prompt" && runsClaude && draft.claudeAccount !== null) {
      const ok = await okToAutomateOn(machine.host ?? null, draft.claudeAccount, savedAccountRef.current, draft);
      if (!ok) return;
    }
    setSaving(true);
    try {
      const id = await saveJobDraft(
        draft.runMode === "action" && !actionLaunchesAgent
          ? { ...draft, prompt: EMPTY_COMPOSER }
          : draft,
        editing ? { project: editing.project, id: editing.job.id, source } : null,
        knownIds?.(null) ?? [],
        machine.host,
      );
      await afterJobSaved({
        id,
        draft,
        before: editing?.job,
        turnOn,
        everywhere: projects.filter(machine.onHost),
        host: machine.host,
        tab: newProject,
        zone: computer.clock?.zone,
      });
      onSaved();
      closed();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEditing
            ? "Could not update the automation"
            : "Could not create the automation",
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    const withCopies = deleteCopies && !running;
    setConfirmDelete(false);
    setSaving(true);
    try {
      await removeJob({ source, id: editing.job.id, host: machine.host }, editing.project, withCopies);
      toast.success("Automation deleted");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  // A nested editor (an AI rewrite's variant) that claims ⌘↵ marks it handled.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || isImeComposing(e)) return;
    if (matchesChord(e, { key: "Enter", meta: true })) {
      e.preventDefault();
      void save();
    }
  };

  // What the user left the editor for, once it has closed.
  const leavingFor = useRef<(() => void) | null>(null);
  const closed = () => {
    onClose();
    leavingFor.current?.();
    leavingFor.current = null;
  };
  const leave = (then: (() => void) | null) => {
    leavingFor.current = then;
    requestClose();
  };
  const skills = {
    commands: fillsSkills ? skillCommands : [],
    onManage: skillsIn
      ? () =>
          leave(() => {
            useAppStore.getState().selectProject(skillsIn);
            useCommandsOpen.getState().request(skillsIn);
          })
      : undefined,
  };

  const { requestClose, guardOpen, dialog } = useDiscardGuard({
    open,
    name: editing ? editing.job.label || editing.job.id : null,
    noun: "automation",
    isDirty: () => touched,
    blocked: () => validationError ?? (imagesPending ? "An attached image is still saving" : null),
    saving,
    onClose: closed,
    onStay: () => (leavingFor.current = null),
    onSave: () => void save(),
  });

  // A scope the picker can't rewrite: a repo job is declared by the project's own
  // checked-in config, which travels with that folder (moving it would mean
  // editing the repo, as its missing Delete already reflects).
  const lockedScope =
    editing && source === "repo" ? displayNameForProjectName(editing.project, storeProjects) : undefined;

  // What removal takes the job from, read off the saved job rather than the
  // draft — the scope on screen may not be the one being deleted.
  const removeScope = editing
    ? jobScopePhrase(editing.job, (name) =>
        displayNameForProjectName(name, storeProjects),
      )
    : "";

  // A job spanning projects is kept out of copies (it would fire on the very
  // copies its runs create), so name the ones the current scope quietly skips.
  const skippedCopies = useMemo(() => {
    if (runProject) return [];
    const present = new Set(storeProjects.map((p) => p.name));
    return storeProjects
      .filter(
        (p) =>
          (draft.everyProject ? machine.onHost(p.name) : draft.targets.includes(p.name)) &&
          isDuplicate(p, present),
      )
      .map((p) => displayNameForProjectName(p.name, storeProjects));
  }, [draft.everyProject, draft.targets, runProject, storeProjects, machine.onHost]);

  const projectOptions = projects
    .filter(machine.onHost)
    .map((p) => ({ value: p, label: displayNameForProjectName(p, storeProjects) }));

  return (
    <>
      <Modal
        open={open}
        onClose={() => leave(null)}
        closeOnEscape={!confirmDelete && !guardOpen && !checkAIOpen && !connecting && !accountDialog}
        closeOnBackdrop={!confirmDelete && !guardOpen && !checkAIOpen && !connecting && !accountDialog}
        backdropClassName="bg-black/50 backdrop-blur-sm"
        contentClassName="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
      >
        <div
          onKeyDown={onKeyDown}
          className="flex h-[min(900px,94vh)] w-[min(720px,calc(100vw-32px))] flex-col"
        >
          <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
            <div className="flex items-center gap-2.5">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--accent-cyan)]/12 text-[var(--accent-cyan)]">
                <ClockIcon size={15} />
              </span>
              <h2 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
                {isEditing ? "Edit automation" : "New automation"}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              {!isEditing && (
                <VideoLink url={JOBS_VIDEO_URL} label="Video guide" length={JOBS_VIDEO_LENGTH} />
              )}
              <button
                type="button"
                onClick={() => leave(null)}
                aria-label="Close"
                className="shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <XIcon />
              </button>
            </div>
          </header>
          {loading ? (
            <div className="flex min-h-[320px] items-center justify-center text-[12px] text-[var(--text-muted)]">
              Loading job…
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pb-6 pt-6">
              <div className="relative flex min-w-0 items-center rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)]/40 transition focus-within:border-[var(--accent-cyan)]/70">
                <EmojiSlotButton
                  inputRef={nameRef}
                  value={draft.emoji}
                  onSelect={(next) => set("emoji", next)}
                  size="md"
                  placeholder={<ClockIcon size={16} />}
                />
                <input
                  ref={nameRef}
                  value={draft.label}
                  onChange={(e) => set("label", e.target.value)}
                  placeholder="Name this automation"
                  className="min-w-0 flex-1 border-none bg-transparent py-3 pl-11 pr-4 text-[15px] font-semibold tracking-tight text-[var(--text-primary)] outline-none placeholder:font-medium placeholder:text-[var(--text-muted)]"
                />
              </div>

              <div className="space-y-2">
                <RunKindPicker
                  value={draft.runMode}
                  onChange={(mode) => set("runMode", mode)}
                />
                {draft.runMode === "prompt" && (
                  <InputComposer
                    key={composerSession}
                    defaultValue={draft.prompt}
                    onChange={setPrompt}
                    placeholder="Check for dependency updates. If there are none, stop. Otherwise duplicate this project with the lpm CLI, upgrade them in the copy, and run the tests."
                    history={composerHistory}
                    aiCwd={aiCwd}
                    memory={memoryFor(runsWith)}
                    skills={skills}
                    footer={
                      <>
                        <span className="min-w-0 flex-1" />
                        <RowModelSelect
                          agent={draft.agent}
                          model={draft.model}
                          effort={draft.effort}
                          defaultAgent={defaultAgent}
                          missing={missingAgents}
                          onChange={patch}
                        />
                      </>
                    }
                  />
                )}
                {draft.runMode === "prompt" && runsWith && missingAgents.includes(runsWith) && (
                  <MissingAgentNote agent={runsWith} computer={computer} />
                )}
                {draft.runMode === "cmd" && (
                  <JobCommandInput value={draft.cmd} onChange={(cmd) => set("cmd", cmd)} />
                )}
                {draft.runMode === "action" && (
                  <JobActionField
                    project={runProject}
                    projectLabel={displayNameForProjectName(runProject ?? "", storeProjects)}
                    options={projectOptions}
                    onProject={(name) => patch({ targets: [name], everyProject: false })}
                    shared={sharedAction}
                    actions={actions}
                    value={draft.action}
                    missing={missing}
                    ranIt={missing === saved?.action && runProject === (saved && scopeProject(saved))}
                    onChange={(name) => set("action", name)}
                  />
                )}
                {draft.runMode === "action" && actionLaunchesAgent && (
                  <InputComposer
                    key={composerSession}
                    defaultValue={draft.prompt}
                    onChange={setPrompt}
                    placeholder={`What should ${selectedAction?.label || "the agent"} work on? Leave empty to just open it.`}
                    history={composerHistory}
                    aiCwd={aiCwd}
                    memory={memoryFor(actionAgent)}
                    skills={skills}
                  />
                )}
                <JobScopeRow
                  sendToOpen={startAt === "sendTo" && !loading}
                  runsInOpen={pickProject}
                  runsInFocused={startAt === "runsIn"}
                  host={machine.host ?? null}
                  draft={draft}
                  patch={patch}
                  options={projectOptions}
                  machines={
                    machine.choices.length > 1 ||
                    listedMachines(draft.machines).some((id) => id !== machine.myId)
                      ? {
                          value: draft.machines,
                          choices: machine.choices,
                          names: editing?.job.machines,
                          myId: machine.myId,
                          onChange: setMachines,
                        }
                      : undefined
                  }
                  lockedScope={lockedScope}
                  canDuplicate={canDuplicate}
                  skippedCopies={skippedCopies}
                  defaultAgent={defaultAgent}
                  onConnect={(service, intent) => setConnecting({ service, intent })}
                  onAccountDialog={setAccountDialog}
                  claude={runsClaude}
                />
                <JobCheckField
                  key={`check-${composerSession}`}
                  value={draft.check}
                  project={runProject}
                  onChange={(check) => set("check", check)}
                  onGenerate={aiCwd ? () => setCheckAIOpen(true) : undefined}
                />
              </div>

              <JobFrequencyCard
                draft={draft}
                patch={patch}
                problem={scheduleProblem}
                ai={{ project: contextProject, cwd: aiCwd ?? "" }}
                event={{
                  project: runProject,
                  host: machine.host,
                  canDuplicate,
                  forge,
                  onPickProject: () => setPickProject((n) => n + 1),
                }}
                computer={computer}
                saved={editing?.job}
              />
            </div>
          )}

          <JobEditorFooter
            draft={draft}
            saved={editing?.job}
            computer={computer}
            forge={forge}
            onTurnOn={
              editing && isOff(editing.job) && !turnOn
                ? () => {
                    setTurnOn(true);
                    set("enabled", true);
                  }
                : undefined
            }
            hint={(touched || isEditing) && !loading ? validationError : null}
            saving={saving}
            imagesPending={imagesPending}
            canSave={canSave}
            onSave={() => void save()}
            onDelete={
              isEditing && source !== "repo"
                ? () => {
                    setDeleteCopies(false);
                    setConfirmDelete(true);
                  }
                : undefined
            }
          />
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete automation?"
        body={
          <>
            Remove{" "}
            <span className="font-medium text-[var(--text-primary)]">
              {editing?.job.label || editing?.job.id}
            </span>
            {removeScope ? ` ${removeScope}` : ""}. This cannot be undone.
            {editing?.job.duplicate && (
              <RemoveCopiesCheckbox
                checked={deleteCopies}
                running={running}
                onChange={setDeleteCopies}
              />
            )}
          </>
        }
        confirmLabel="Delete"
        variant="destructive"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
      {aiCwd && (
        <CheckAIModal
          open={checkAIOpen}
          project={runProject}
          task={checkTask(draft, selectedAction)}
          aiProject={contextProject}
          aiCwd={aiCwd}
          onClose={() => setCheckAIOpen(false)}
          onUse={(check) => set("check", check)}
        />
      )}
      <SendToConnectModal
        destination={connecting?.service ?? null}
        host={machine.host ?? null}
        intent={connecting?.intent}
        onClose={() => setConnecting(null)}
        onAdded={(ids) => {
          // A chat added from this job is one it means to send to.
          if (connecting?.intent !== "add") return;
          setTouched(true);
          setDraft((d) => ({ ...d, sendTo: [...d.sendTo, ...ids.filter((id) => !d.sendTo.includes(id))] }));
        }}
      />
      <JobAccountDialogs
        dialog={accountDialog}
        host={machine.host ?? null}
        onClose={() => setAccountDialog(null)}
        onAdded={(account) => {
          // An account added from this automation is one it means to run on.
          patch({ claudeAccount: account.id });
          setAccountDialog({ kind: "signIn", account });
        }}
      />
      {dialog}
    </>
  );
}
