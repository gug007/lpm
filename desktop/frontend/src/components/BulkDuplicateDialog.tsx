import { useEffect, useMemo, useRef, useState } from "react";
import { GitBranch, Package, RefreshCw } from "lucide-react";
import { useCopyTargets } from "../hooks/useCopyTargets";
import { useEventListener } from "../hooks/useEventListener";
import { Modal } from "./ui/Modal";
import { EMPTY_COMPOSER, type ComposerValue } from "./InputComposer";
import { CopyCountField } from "./CopyCountField";
import { CopyFolderField } from "./CopyFolderField";
import { CopyRow } from "./CopyRow";
import { CopyRunConfig } from "./CopyRunConfig";
import { CopyTaskList } from "./CopyTaskList";
import { CopyTasksHeader } from "./CopyTasksHeader";
import { CurrentRunRow } from "./CurrentRunRow";
import { DuplicateDialogHeader } from "./DuplicateDialogHeader";
import { SharedPromptField } from "./SharedPromptField";
import { SharedRunSection } from "./SharedRunSection";
import { SingleCopyFields } from "./SingleCopyFields";
import { SwitchRow } from "./SwitchRow";
import { WorktreeFilesRow } from "./WorktreeFilesRow";
import { CopyPortsRow } from "./CopyPortsRow";
import { CopyScriptsSection } from "./CopyScriptsSection";
import { WorktreeIssueRow } from "./WorktreeIssueRow";
import { WorktreeStartRow } from "./WorktreeStartRow";
import { DuplicateSpaceLine } from "./DuplicateSpaceLine";
import { SideBySideOption } from "./SideBySideOption";
import { CollapsibleSection } from "./CollapsibleSection";
import { CARD_CLASS, HELPER_TEXT, SECTION_LABEL } from "./ui/fields";
import { getSettings, saveSettings } from "../store/settings";
import { useAppStore } from "../store/app";
import { useHostFolders } from "../peer/useHostFolders";
import { isPeerName, peerSlugOf, stripMarker } from "../peer/markers";
import { promptAgent } from "../promptSlot";
import { flattenRunnableActions } from "../actionTree";
import { findParentProject, projectDisplayName } from "./ProjectNameDisplay";
import { RunModelSelect } from "./RunModelSelect";
import { useCopyScripts } from "./useCopyScripts";
import { useIsGitRepo } from "./useIsGitRepo";
import { useWorktreeIssue } from "../hooks/useWorktreeIssue";
import { useWorktreeStart } from "../hooks/useWorktreeStart";
import type { IssueStart, OpenIssue } from "../issues";
import { copyAbouts, copyLabels, labelsToSave, newCopyDraft, type CopyDraft } from "../copyDrafts";
import { createLabel, runName, sharedRunNote, untaskedNote } from "../copyRunWords";
import { copiesPrompted, copyTasks, runAgent, standIn, standInNote, type RunChoice } from "../copyRuns";
import { toOneEach, toSameTask, withOwnTasks } from "../copyTaskEach";
import { agentRun, pickFor } from "../copyAgents";
import { clampCopies, freshDraft, MAX_COPIES, MIN_COPIES, type DuplicateDraft } from "../duplicateDraft";
import { EMPTY_PICK, pickSummary, switchableCLI, type ModelPick, type SwitchableCLI } from "../agentModelSwitch";
import type { SideBySideLayout } from "../sideBySide";
import type {
  AICLI,
  CopyOverride,
  CopyRunMode,
  DuplicateMode,
  ProjectInfo,
  RunMode,
  SpawnTask,
} from "../types";
import { MACHINE } from "../machineWords";
import { isImeComposing } from "../imeComposing";

export interface BulkDuplicateOptions {
  mode: DuplicateMode;
  excludeUncommitted: boolean;
  reinstallDeps: boolean;
  pullLatest: boolean;
  labels: string[];
  // Index-aligned with `labels`: what each copy is for, links included.
  abouts: string[];
  // Index-aligned with `labels`: the id each copy's folder is named after
  // (`<original>-<id>`), fixed when the draft was made so an edited label never
  // renames the folder.
  folderIds: string[];
  // One entry per copy (index-aligned with `labels`): the tasks to run on that
  // copy, resolved from either its override or the shared default.
  tasksPerCopy: SpawnTask[][];
  // Run in duplicates: the prompt as it read on confirm, for run #1.
  prompt?: ComposerValue;
  // Index-aligned with `labels`: the project each copy is duplicated FROM (a
  // local name or a prefixed peer name), so a copy can be created on whichever
  // Mac already has the project. No files ever move between machines.
  targetsPerCopy: string[];
  groupName: string;
  // The issue new worktrees start from.
  issue?: IssueStart;
  // The branch they start from; unset for the commit the project is on.
  from?: string;
  // Show run #1 and the copies next to each other as the copies land.
  sideBySide: boolean;
  sideBySideLayout: SideBySideLayout;
}

// Runs the prompt, as the dialog has it on confirm, in the terminal it was typed
// for: run #1.
export type RunPromptHere = (prompt: ComposerValue) => Promise<void>;

// Everything the "run in duplicates" flow (a composer's split button) hands the
// dialog to pre-fill itself: the current prompt (text + attachments), how many
// copies to spin up, and how each copy runs it — the originating project action
// when the terminal was launched from one (preferred, since the action
// regenerates a clean command per copy), otherwise the raw launch command.
export interface DuplicatePromptSeed {
  prompt: ComposerValue;
  count: number;
  command?: string;
  actionName?: string;
  // The agent in run #1's terminal, for a copy whose own can't take the prompt.
  agent?: AICLI;
  // What lpm last saw run #1's agent running, shown on its row.
  currentPick?: ModelPick;
}

interface BulkDuplicateDialogProps {
  open: boolean;
  project: ProjectInfo | null;
  // "copy" creates standalone copies; "worktree" creates linked Git worktrees.
  // Chosen by the caller (a separate menu item / entry point), not toggled here.
  mode: DuplicateMode;
  // The target lives on a paired Mac: the copies are created there, and go in
  // its folders when it shares them.
  remote?: boolean;
  folderNames: string[];
  // Opened from a composer's "run in duplicates": pre-fill the shared prompt,
  // the copy count, and how each copy runs it — the originating project action
  // when the terminal came from one (preferred), else the raw agent command.
  // When set, the run section stays collapsed and these one-off choices are NOT
  // persisted as the user's duplicate defaults.
  seed?: DuplicatePromptSeed;
  // Opens as it was when a request made nothing.
  draft?: DuplicateDraft;
  onCancel: () => void;
  onConfirm: (count: number, opts: BulkDuplicateOptions, draft: DuplicateDraft) => void;
}

export function BulkDuplicateDialog({
  open,
  project,
  mode: duplicateMode,
  remote = false,
  folderNames,
  seed,
  draft,
  onCancel,
  onConfirm,
}: BulkDuplicateDialogProps) {
  const seeded = seed !== undefined;
  // One draft per copy, with those past `count` kept in case it goes back up: a
  // number being typed passes through smaller ones.
  const [drafts, setDrafts] = useState<CopyDraft[]>(() => [newCopyDraft("")]);
  const [count, setCount] = useState(1);
  // A single copy of the plain dialog has no run menu of its own.
  const copies = useMemo(
    () =>
      count === 1 && !seeded
        ? drafts.slice(0, 1).map((c) => ({ ...c, override: null }))
        : drafts.slice(0, count),
    [drafts, count, seeded],
  );
  // The shared default applied to every copy that doesn't override it.
  const [mode, setMode] = useState<RunMode>("none");
  const [actionName, setActionName] = useState("");
  const [command, setCommand] = useState("");
  const [composer, setComposer] = useState<ComposerValue>(EMPTY_COMPOSER);
  // Every copy has a task of its own (copyTaskEach.ts) instead of `composer`.
  const [taskEach, setTaskEach] = useState(false);
  // Which copy's override editor is expanded (`null` = none).
  const [editing, setEditing] = useState<number | null>(null);
  const [excludeUncommitted, setExcludeUncommitted] = useState(false);
  const [reinstallDeps, setReinstallDeps] = useState(false);
  const [pullLatest, setPullLatest] = useState(true);
  const [sideBySide, setSideBySide] = useState(true);
  const [sideBySideLayout, setSideBySideLayout] = useState<SideBySideLayout>("columns");
  const [groupName, setGroupName] = useState("");
  // Persisted open/closed state of the collapsible cards (collapsed by default).
  const [runOpen, setRunOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  // Bumped each time the dialog opens. Keys the shared prompt composer so it
  // remounts against the freshly reset state below — the dialog can stay mounted
  // across open/close (Sidebar's Duplicate), and without this a reopened field
  // would keep seeding from the previous session's retained draft.
  const [openSession, setOpenSession] = useState(0);
  // Bumped to remount the shared prompt with an issue's text put in or taken out.
  const [promptSession, setPromptSession] = useState(0);
  // Bumped to move the keyboard into the shared prompt.
  const [promptFocus, setPromptFocus] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const firstLabel = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState(0);
  const issueRow = useRef<HTMLDivElement>(null);
  const { issue, reading: readingIssue, pick: pickWorktreeIssue, restore: restoreIssue } = useWorktreeIssue(
    project?.root ?? "",
    (text) => replaceIssuePrompt(text),
  );
  // The picked issue's text leads the prompt; what the user typed stays below it.
  const issuePrompt = useRef("");
  const replaceIssuePrompt = (text: string) => {
    const before = issuePrompt.current;
    const own = before && composer.text.startsWith(before) ? composer.text.slice(before.length) : composer.text;
    issuePrompt.current = text;
    setComposer({ ...composer, text: [text, own.trim()].filter(Boolean).join("\n\n") });
    setPromptSession((n) => n + 1);
    // The keyboard goes on to the prompt unless it was moved while the issue was read.
    const waiting = text !== "" && issueRow.current?.contains(document.activeElement);
    setPromptFocus((n) => (waiting && runOpen && showPrompt ? n + 1 : 0));
  };

  const projects = useAppStore((s) => s.projects);
  const scripts = useCopyScripts(open ? (project?.name ?? "") : "");
  const savingScripts = useRef(false);
  const projectDisplay = project
    ? projectDisplayName(project, findParentProject(project, projects))
    : "";

  // An untouched label shows the name the copy gets in the sidebar: the
  // original's display name plus the copy's folder id (ProjectNameDisplay).
  const baseName = project?.parentName || project?.name || "";
  const baseProject = projects.find((p) => p.name === baseName);
  const base = baseProject?.label || stripMarker(baseName);

  // Each time the dialog opens the keyboard is in the first label with its random
  // ending selected, so typing names the copy after the project.
  useEffect(() => {
    const field = firstLabel.current;
    if (!opened || !field) return;
    field.focus();
    const from = base && field.value.startsWith(`${base}-`) ? base.length + 1 : field.value.length;
    field.setSelectionRange(from, field.value.length);
  }, [opened]);

  // Shown as run #1 in the seeded (composer) flow — the current project runs the
  // prompt in place, so it's listed above the fresh copies rather than created.
  const currentName = projectDisplay || "This project";

  // The full action tree drives the picker (it drills into menus / split
  // buttons); the flattened runnable set is for "is anything runnable?" checks,
  // default seeding, and resolving the selected action by name.
  const actionTree = project?.actions ?? [];
  const runnableActions = flattenRunnableActions(actionTree);

  const hostFolders = useHostFolders((s) => s.bySlug);
  const sourceName = project?.name ?? "";
  const targets = useCopyTargets(sourceName, projects);
  const showTargets = targets.length > 1;

  // A Mac can disconnect while the dialog is open, removing its entry from
  // `targets` — remap any copy still pointing at it back to the source location
  // so a stale target is never submitted (and the select never renders a value
  // outside its options).
  useEffect(() => {
    if (!sourceName || targets.length === 0) return;
    const valid = new Set(targets.map((t) => t.name));
    const fallback = valid.has(sourceName) ? sourceName : targets[0].name;
    setDrafts((prev) =>
      prev.some((c) => c.target !== "" && !valid.has(c.target))
        ? prev.map((c) =>
            c.target !== "" && !valid.has(c.target) ? { ...c, target: fallback } : c,
          )
        : prev,
    );
  }, [targets, sourceName, opened]);

  useEffect(() => {
    if (!open) return;
    const s = getSettings();
    const start = draft ?? freshDraft(sourceName, runnableActions, s, seed);
    setDrafts(start.copies);
    setCount(start.count);
    setMode(start.mode);
    setActionName(start.actionName);
    setCommand(start.command);
    setComposer(start.composer);
    setTaskEach(start.taskEach);
    restoreIssue(start.issue);
    issuePrompt.current = start.issuePrompt;
    worktreeStart.setPicked(start.from);
    setEditing(null);
    setExcludeUncommitted(start.excludeUncommitted);
    setReinstallDeps(start.reinstallDeps);
    setPullLatest(start.pullLatest);
    setSideBySide(s.runInDuplicatesSideBySide ?? true);
    setSideBySideLayout(s.runInDuplicatesLayout ?? "columns");
    setGroupName(start.groupName);
    setPromptFocus(0);
    setRunOpen(start.runOpen);
    setOptionsOpen(start.optionsOpen);
    setOpenSession((n) => n + 1);
    setOpened((n) => n + 1);
  }, [open, project?.name, draft]);

  const toggleRunOpen = () => {
    const next = !runOpen;
    setRunOpen(next);
    setPromptFocus(0);
    saveSettings({ duplicateRunSectionOpen: next });
  };
  const toggleOptionsOpen = () => {
    const next = !optionsOpen;
    setOptionsOpen(next);
    saveSettings({ duplicateOptionsSectionOpen: next });
  };

  const changeCount = (next: number) => {
    const n = clampCopies(next);
    setCount(n);
    setDrafts((prev) =>
      prev.length >= n
        ? prev
        : [...prev, ...Array.from({ length: n - prev.length }, () => newCopyDraft(sourceName))],
    );
    setEditing((e) => (e !== null && e >= n ? null : e));
  };

  const patchCopy = (i: number, patch: Partial<CopyDraft>) =>
    setDrafts((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));

  const patchOverrideAt = (i: number, patch: Partial<CopyOverride>) =>
    setDrafts((prev) =>
      prev.map((c, idx) =>
        idx === i && c.override
          ? { ...c, override: { ...c.override, ...patch } }
          : c,
      ),
    );

  // Switch a copy between inheriting the default and an explicit override. A
  // fresh override starts from the default's action, command and prompt.
  const pickCopyMode = (i: number, next: CopyRunMode) => {
    if (next === "default") return patchCopy(i, { override: null });
    setDrafts((prev) =>
      prev.map((c, idx) => {
        if (idx !== i) return c;
        const seeded: CopyOverride = c.override
          ? { ...c.override, mode: next }
          : { mode: next, actionName, command, prompt: null };
        // Switching to "action" needs a concrete action — fall back to the
        // first runnable when neither the default nor a prior override set one.
        if (next === "action" && !seeded.actionName)
          seeded.actionName = runnableActions[0]?.name ?? "";
        return { ...c, override: seeded };
      }),
    );
  };

  const single = count === 1;
  const isWorktree = duplicateMode === "worktree";
  const notGitRepo = useIsGitRepo(project?.root, isWorktree) === false;
  const item = isWorktree ? "worktree" : "copy";
  const items = isWorktree ? "worktrees" : "copies";
  const noun = single ? item : items;
  const copyRef = single ? `the ${item}` : `each ${item}`;
  // With a per-copy Mac picker the dialog's "remote-ness" is per copy; without
  // one it falls back to the source-level `remote` prop.
  const targetOf = (c: CopyDraft) => c.target || sourceName;
  const madeOf = useMemo(
    () => [...new Set(copies.map((c) => c.target || sourceName))],
    [copies, sourceName],
  );
  const worktreeStart = useWorktreeStart(project?.root, open && isWorktree && !notGitRepo, madeOf);
  const anyRemoteCopy = showTargets ? copies.some((c) => isPeerName(targetOf(c))) : remote;
  const spaceTarget = copies[0] ? targetOf(copies[0]) : sourceName;
  const spaceWhere = isPeerName(spaceTarget)
    ? (targets.find((t) => t.name === spaceTarget)?.label ?? MACHINE.otherMachine)
    : MACHINE.thisMachine;
  // A copy can go in a folder of the machine it is made on: this Mac, or a
  // paired one that shares its folders.
  const copyFolders = (c: CopyDraft) => {
    const slug = peerSlugOf(targetOf(c));
    return slug ? hostFolders[slug]?.groups.map((g) => g.name) : folderNames;
  };
  const anyGroupableCopy = copies.some((c) => copyFolders(c) !== undefined);
  const folderOptions = Array.from(
    new Set(copies.flatMap((c) => copyFolders(c) ?? []).map((n) => n.trim()).filter(Boolean)),
  );
  const trimmedGroup = groupName.trim();
  const hasGroup = !single && anyGroupableCopy && trimmedGroup.length > 0;
  // Hold submit while any prompt — the shared default or a per-copy override —
  // still has an image saving to disk.
  // The same history recall + AI-edit wiring is shared by the default composer
  // and every per-copy override composer.
  const composerHistory = project
    ? {
        terminalId: project.name,
        projectName: project.name,
        terminalLabel: project.name,
      }
    : undefined;
  const aiCwd = project?.root || undefined;

  // The prompt is a task for an AI agent, so only show it when the run target
  // actually launches one (claude / codex / …). Run in duplicates always has it,
  // as the project itself runs it whatever the copies do.
  const sharedRun: RunChoice = { mode, actionName, command };
  const tabAgent = seed?.agent ?? null;
  const promptCli = runAgent(sharedRun, actionTree, tabAgent);
  const showPrompt = seeded || promptCli !== null;
  const sharedPrompt = showPrompt ? composer : EMPTY_COMPOSER;
  const prompted = copiesPrompted(copies, sharedRun, actionTree, tabAgent);
  const sharedStandIn = standIn(sharedRun, sharedPrompt, actionTree, tabAgent);
  const editPrompt = () => {
    setRunOpen(true);
    setPromptFocus((n) => n + 1);
  };
  const runOf = (copy: CopyDraft): RunChoice => copy.override ?? sharedRun;
  const agentOf = (run: RunChoice) => runAgent(run, actionTree, tabAgent);
  // Run in duplicates is one prompt for every run, so only the plain dialog
  // offers a task each.
  const takesTasks = !seeded && copies.some((c) => agentOf(runOf(c)) !== null);
  const each = taskEach && takesTasks;
  const imagesPending = each
    ? copies.some((c) => c.task?.pending)
    : composer.pending || copies.some((c) => c.override?.prompt?.pending);
  const splitTask = (next: boolean) => {
    setTaskEach(next);
    setDrafts((prev) => (next ? toOneEach(prev, sharedPrompt) : toSameTask(prev)));
  };
  // Racing models: each run can start its agent on its own model, or another
  // agent, when the shared run launches Claude Code or Codex.
  const launchCli = seeded ? switchableCLI(promptCli) : null;
  const ownCli = (run: CopyOverride) => switchableCLI(agentOf(run));
  const pickAgent = (i: number, cli: SwitchableCLI) => {
    const prompt = copies[i].override?.prompt ?? null;
    const run = cli === launchCli ? prompt && sharedRun : agentRun(cli, actionTree);
    patchCopy(i, { override: run && { ...run, prompt }, model: EMPTY_PICK });
  };
  const currentModel = launchCli && seed?.currentPick ? pickSummary(launchCli, seed.currentPick) : "";
  const names = { base, cli: launchCli, ownCli, issue, taken: projects.flatMap((p) => p.label ?? []) };
  const labels = copyLabels(copies, names);
  const abouts = copyAbouts(copies, issue);

  // Recaps shown in each collapsed section's header.
  const runSummary = runName(sharedRun, sharedPrompt, actionTree, tabAgent);
  const optionsSummary =
    [
      isWorktree && "New Git branch",
      !isWorktree && excludeUncommitted && "Committed only",
      !isWorktree && pullLatest && "Pull latest",
      reinstallDeps && (isWorktree ? "Install deps" : "Reinstall"),
      project?.copyPorts && "Own ports",
    ]
      .filter(Boolean)
      .join(" · ") || "None";

  // Starting from an issue is starting an agent on it, so a run that starts none
  // moves to the first action that does.
  const pickIssue = (next: OpenIssue) => {
    const agent = showPrompt ? undefined : runnableActions.find((a) => promptAgent(a.cmd));
    if (agent) {
      setMode("action");
      setActionName(agent.name);
    }
    setRunOpen(true);
    // Its text goes to all of them.
    if (each) splitTask(false);
    pickWorktreeIssue(next);
  };
  const clearIssue = () => {
    restoreIssue(null);
    if (issuePrompt.current) replaceIssuePrompt("");
  };

  const pickMode = (next: RunMode) => {
    setMode(next);
    if (next === "action" && !actionName && runnableActions.length > 0) {
      setActionName(runnableActions[0].name);
    }
  };

  const overrideSummary = (override: CopyOverride | null): string =>
    override ? runName(override, override.prompt ?? sharedPrompt, actionTree, tabAgent) : runSummary;

  const confirmLabel = imagesPending
    ? "Attaching images…"
    : readingIssue
      ? "Reading the issue…"
      : seeded
        ? `Run ${count + 1} in parallel`
        : createLabel(copies.map(runOf), { item, items }, actionTree, tabAgent);

  const handleConfirm = async () => {
    if (!project || notGitRepo || readingIssue || savingScripts.current) return;
    if (scripts.unsaved()) {
      savingScripts.current = true;
      const saved = await scripts.save();
      savingScripts.current = false;
      if (!saved) return;
    }
    // A seeded (composer-triggered) run points at that terminal's agent command
    // for this one duplication — don't let it overwrite the user's remembered
    // "run on each copy" defaults for the normal Duplicate flow.
    if (!seeded) {
      saveSettings({
        duplicateExcludeUncommitted: excludeUncommitted,
        duplicateReinstallDeps: reinstallDeps,
        duplicatePullLatest: pullLatest,
        // An issue's run is for that issue, not the user's usual one.
        ...(!issue && {
          duplicateRunMode: mode,
          duplicateActionName: actionName || undefined,
          duplicateCommand: command || undefined,
        }),
      });
    } else {
      saveSettings({ runInDuplicatesSideBySide: sideBySide, runInDuplicatesLayout: sideBySideLayout });
    }
    const valid = new Set(targets.map((t) => t.name));
    const fallback = valid.has(sourceName) || targets.length === 0 ? sourceName : targets[0].name;
    onConfirm(count, {
      mode: duplicateMode,
      excludeUncommitted: isWorktree ? false : excludeUncommitted,
      reinstallDeps,
      pullLatest: isWorktree ? false : pullLatest,
      labels: labelsToSave(copies, names),
      abouts,
      folderIds: copies.map((c) => c.folderId),
      tasksPerCopy: copyTasks(
        each ? withOwnTasks(copies, sharedRun) : copies,
        sharedRun,
        sharedPrompt,
        actionTree,
        launchCli !== null,
        tabAgent,
      ),
      prompt: seeded ? composer : undefined,
      targetsPerCopy: copies.map((c) => {
        const t = targetOf(c);
        return valid.size === 0 || valid.has(t) ? t : fallback;
      }),
      groupName: single || !anyGroupableCopy ? "" : trimmedGroup,
      issue: issue ? { number: issue.number, title: issue.title } : undefined,
      from: worktreeStart.fromName,
      sideBySide: seeded && sideBySide,
      sideBySideLayout,
    }, {
      copies: drafts,
      count,
      mode,
      actionName,
      command,
      composer,
      taskEach,
      issue,
      issuePrompt: issuePrompt.current,
      from: worktreeStart.from,
      excludeUncommitted,
      reinstallDeps,
      pullLatest,
      groupName,
      runOpen,
      optionsOpen,
    });
  };

  // Enter confirms from the count or command field; leave it to the focused
  // control when a button (segment, picker option, toggle) has focus, and let
  // Shift+Enter add a newline while composing a prompt. The dialog floats
  // without a backdrop, so only confirm while focus is actually inside it —
  // Enter in the terminal or sidebar must not create copies.
  useEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Enter" || isImeComposing(e)) return;
      if (!contentRef.current?.contains(document.activeElement)) return;
      if (document.activeElement instanceof HTMLButtonElement) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        e.shiftKey &&
        (active instanceof HTMLTextAreaElement || active?.isContentEditable)
      )
        return;
      e.preventDefault();
      if (imagesPending) return;
      void handleConfirm();
    },
    document,
    open,
  );

  return (
    <Modal
      open={open}
      onClose={onCancel}
      ref={contentRef}
      backdrop={false}
      draggable
      holdTop
      zIndexClassName="z-[60]"
      contentClassName="flex max-h-[min(85vh,var(--modal-room,100vh))] w-[min(680px,92vw)] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <DuplicateDialogHeader
        projectName={projectDisplay}
        isWorktree={isWorktree}
        notGitRepo={notGitRepo}
        run={seeded ? { prompt: composer, copies: count, prompted, onEditPrompt: editPrompt } : undefined}
        onClose={onCancel}
      />

      <div className="min-h-0 flex-1 space-y-3 overflow-y-scroll pb-6 pl-6 pr-4 pt-5">
        <div className={CARD_CLASS}>
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <span className={SECTION_LABEL}>
              {seeded ? "Parallel runs" : isWorktree ? "Worktrees" : "Copies"}
            </span>
            <CopyCountField
              value={seeded ? count + 1 : count}
              min={seeded ? MIN_COPIES + 1 : MIN_COPIES}
              max={seeded ? MAX_COPIES + 1 : MAX_COPIES}
              onChange={(n) => changeCount(seeded ? n - 1 : n)}
              what={seeded ? "parallel runs" : items}
            />
          </div>

          <div className="border-t border-[var(--border)] px-4 py-3">
            {!seeded && single ? (
              <SingleCopyFields
                label={labels[0]}
                onLabelChange={(typedLabel) => patchCopy(0, { typedLabel })}
                labelRef={firstLabel}
                about={abouts[0]}
                onAboutChange={(typedAbout) => patchCopy(0, { typedAbout })}
                targets={showTargets ? targets : undefined}
                target={targetOf(copies[0])}
                onTargetChange={(target) => patchCopy(0, { target })}
                remote={anyRemoteCopy}
                item={item}
                issueNamed={issue !== null && copies[0].typedLabel === null && copies[0].typedAbout === null}
              />
            ) : (
              <div>
                {!single && anyGroupableCopy && (
                  <CopyFolderField value={groupName} onChange={setGroupName} folders={folderOptions} />
                )}

                <div className={`space-y-1.5 ${!single ? "mt-3" : ""}`}>
                  {seeded && <CurrentRunRow name={currentName} model={currentModel} />}
                  {copies.map((copy, i) => {
                    const cli = launchCli && (copy.override ? ownCli(copy.override) : launchCli);
                    return (
                      <CopyRow
                        key={i}
                        index={seeded ? i + 1 : i}
                        label={labels[i]}
                        onLabelChange={(typedLabel) => patchCopy(i, { typedLabel })}
                        labelRef={i === 0 ? firstLabel : undefined}
                        about={abouts[i]}
                        onAboutChange={(typedAbout) => patchCopy(i, { typedAbout })}
                        own={copy.override !== null}
                        item={item}
                        summary={overrideSummary(copy.override)}
                        expanded={editing === i}
                        onToggleExpand={() => setEditing(editing === i ? null : i)}
                        targets={showTargets ? targets : undefined}
                        target={targetOf(copy)}
                        onTargetChange={(target) => patchCopy(i, { target })}
                        runConfig={
                          <CopyRunConfig
                            actions={actionTree}
                            tabAgent={tabAgent}
                            override={copy.override}
                            sharedNote={sharedRunNote(sharedRun, runSummary, item)}
                            sharedPrompt={sharedPrompt}
                            task={each ? (copy.task ?? EMPTY_COMPOSER) : undefined}
                            onTask={(task) => patchCopy(i, { task })}
                            hasAgent={agentOf(runOf(copy)) !== null}
                            item={item}
                            others={seeded ? (single ? currentName : "the other runs") : `the other ${items}`}
                            onChangeMode={(m) => pickCopyMode(i, m)}
                            onPatchOverride={(patch) => patchOverrideAt(i, patch)}
                            history={composerHistory}
                            aiCwd={aiCwd}
                          />
                        }
                        modelSelect={
                          launchCli &&
                          cli && (
                            <RunModelSelect
                              cli={cli}
                              first={launchCli}
                              onAgent={(next) => pickAgent(i, next)}
                              same={!copy.override}
                              value={pickFor(cli, copy.model)}
                              onChange={(model) => patchCopy(i, { model })}
                              project={targetOf(copy)}
                            />
                          )
                        }
                      />
                    );
                  })}
                </div>

                <p className={`mt-2 ${HELPER_TEXT}`}>
                  {seeded
                    ? `Run #1 is ${currentName} — the prompt runs in its existing terminal; the rest are fresh copies.`
                    : !anyGroupableCopy
                      ? showTargets
                        ? `The copies are created on the chosen ${MACHINE.noun}, from its own copy of the project.`
                        : `The copies are created on the connected ${MACHINE.noun}.`
                      : hasGroup
                        ? `The copies are grouped under “${trimmedGroup}” in the sidebar.`
                        : "Name a folder above to keep the copies together in the sidebar, or leave it blank."}
                  {anyRemoteCopy &&
                    (anyGroupableCopy || seeded) &&
                    ` Copies set to ${MACHINE.anotherMachine} are created there, from that ${MACHINE.noun}'s own copy of the project.`}{" "}
                  Use the menu beside a copy to run a different action or command
                  on it.
                </p>
                {seeded && (
                  <div className="-mx-4 -mb-3 mt-3 border-t border-[var(--border)]">
                    <SideBySideOption
                      enabled={sideBySide}
                      onEnabledChange={setSideBySide}
                      layout={sideBySideLayout}
                      onLayoutChange={setSideBySideLayout}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {isWorktree && !seeded && !notGitRepo && project?.root && (
          <WorktreeStartRow root={project.root} start={worktreeStart} />
        )}
        {isWorktree && !seeded && !notGitRepo && project?.root && (
          <WorktreeIssueRow
            key={openSession}
            ref={issueRow}
            root={project.root}
            issue={issue}
            reading={readingIssue}
            onPick={pickIssue}
            onClear={clearIssue}
          />
        )}

        <SharedRunSection
          title={single ? `Run on the ${item}` : `Run on each ${item}`}
          open={runOpen}
          onToggle={toggleRunOpen}
          summary={runSummary}
          run={sharedRun}
          actions={actionTree}
          onMode={pickMode}
          onActionName={setActionName}
          onCommand={setCommand}
          copyRef={copyRef}
          note={sharedStandIn ? standInNote(sharedRun, sharedStandIn.name, actionTree, copyRef) : undefined}
          prompt={
            (showPrompt || each) && (
              <>
                {takesTasks && !single && (
                  <CopyTasksHeader each={each} onEach={splitTask} disabled={imagesPending} />
                )}
                {each && !single ? (
                  <CopyTaskList
                    tasks={copies.map((c, i) => ({
                      label: labels[i],
                      task: c.task ?? EMPTY_COMPOSER,
                      note: agentOf(runOf(c)) ? undefined : untaskedNote(overrideSummary(c.override)),
                    }))}
                    onChange={(i, task) => patchCopy(i, { task })}
                    item={item}
                  />
                ) : (
                  <SharedPromptField
                    key={`${openSession}-${promptSession}-${each}`}
                    value={each ? (copies[0].task ?? EMPTY_COMPOSER) : composer}
                    onChange={each ? (task) => patchCopy(0, { task }) : setComposer}
                    copyRef={copyRef}
                    runs={seeded ? { currentName, copies: count, prompted } : undefined}
                    focusRequest={promptFocus}
                    history={composerHistory}
                    aiCwd={aiCwd}
                  />
                )}
              </>
            )
          }
        />

        <CollapsibleSection
          title="Options"
          open={optionsOpen}
          onToggle={toggleOptionsOpen}
          summary={optionsSummary}
        >
          <div className="divide-y divide-[var(--border)]">
            {!isWorktree && (
              <>
                <SwitchRow
                  checked={excludeUncommitted}
                  onChange={setExcludeUncommitted}
                  icon={<GitBranch size={18} />}
                  title="Committed work only"
                  description={`Reset ${copyRef} to the last commit, dropping uncommitted changes.`}
                />
                <SwitchRow
                  checked={pullLatest}
                  onChange={setPullLatest}
                  icon={<RefreshCw size={18} />}
                  title="Pull latest changes"
                  description={`Bring ${copyRef} up to the newest commits on its branch.`}
                />
              </>
            )}
            <SwitchRow
              checked={reinstallDeps}
              onChange={setReinstallDeps}
              icon={<Package size={18} />}
              title={
                isWorktree ? "Install dependencies" : "Reinstall dependencies"
              }
              description={
                isWorktree
                  ? `Install dependencies in ${copyRef} after Git creates it.`
                  : `Copy without dependencies, then install them fresh in ${copyRef}.`
              }
            />
            {isWorktree && !notGitRepo && sourceName && <WorktreeFilesRow projectName={sourceName} />}
            {project && <CopyPortsRow project={project} count={count} isWorktree={isWorktree} />}
          </div>
        </CollapsibleSection>

        <CopyScriptsSection
          form={scripts}
          session={openSession}
          originalName={baseProject ? projectDisplayName(baseProject) : projectDisplay}
          item={item}
        />
      </div>

      <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--border)] px-6 pb-6 pt-4">
        <DuplicateSpaceLine
          project={spaceTarget}
          worktree={isWorktree}
          count={count}
          noun={noun}
          where={spaceWhere}
        />
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-4 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={!project || imagesPending || notGitRepo || readingIssue}
          className="shrink-0 whitespace-nowrap rounded-lg bg-[var(--text-primary)] px-4 py-2 text-[13px] font-medium text-[var(--bg-primary)] shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
