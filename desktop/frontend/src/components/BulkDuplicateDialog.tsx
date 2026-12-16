import { useEffect, useMemo, useRef, useState } from "react";
import { Folder, GitBranch, Package, RefreshCw, X } from "lucide-react";
import { useEventListener } from "../hooks/useEventListener";
import { Modal } from "./ui/Modal";
import { ActionPicker } from "./ActionPicker";
import {
  InputComposer,
  EMPTY_COMPOSER,
  type ComposerValue,
} from "./InputComposer";
import { splitByImageTokens } from "./composerEditor";
import { quoteImagePathForPaste } from "../composerValue";
import { AboutField } from "./AboutField";
import { CopyRow, focusLabelSuffix } from "./CopyRow";
import { CopyMacSelect, type CopyTargetOption } from "./CopyMacSelect";
import { ShellCommandInput } from "./ShellCommandInput";
import { SwitchRow } from "./SwitchRow";
import { WorktreeFilesRow } from "./WorktreeFilesRow";
import { CopyPortsRow } from "./CopyPortsRow";
import { CopyScriptsSection } from "./CopyScriptsSection";
import { WorktreeIssueRow } from "./WorktreeIssueRow";
import { DuplicateSpaceLine } from "./DuplicateSpaceLine";
import { SideBySideOption } from "./SideBySideOption";
import { CollapsibleSection } from "./CollapsibleSection";
import { SegmentedControl } from "./ui/SegmentedControl";
import {
  CARD_CLASS,
  FIELD_CLASS,
  HELPER_TEXT,
  SECTION_LABEL,
} from "./ui/fields";
import { getSettings, saveSettings } from "../store/settings";
import { useAppStore } from "../store/app";
import { usePeerState } from "../peer/usePeerState";
import { useHostFolders } from "../peer/useHostFolders";
import { isPeerName, peerSlugOf, stripMarker } from "../peer/markers";
import { detectAICLI } from "../slashCommands";
import { findActionByPath, flattenRunnableActions } from "../actionTree";
import { findParentProject, projectDisplayName } from "./ProjectNameDisplay";
import { RunModelSelect } from "./RunModelSelect";
import { useCopyScripts } from "./useCopyScripts";
import { useIsGitRepo } from "./useIsGitRepo";
import { useWorktreeIssue } from "../hooks/useWorktreeIssue";
import type { IssueStart, OpenIssue } from "../issues";
import { EMPTY_PICK, pickSummary, switchableCLI, type ModelPick } from "../agentModelSwitch";
import type { SideBySideLayout } from "../sideBySide";
import type {
  CopyOverride,
  CopyRunMode,
  DuplicateMode,
  ProjectInfo,
  RunMode,
  SpawnTask,
} from "../types";
import { MACHINE } from "../machineWords";
import { isImeComposing } from "../imeComposing";

const MIN_COUNT = 1;
const MAX_COUNT = 50;

// Mirror the backend's id alphabet: the backend names the copy's folder from
// this id when it accepts it.
const NAME_ALPHABET =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function randomId6(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += NAME_ALPHABET[bytes[i] % NAME_ALPHABET.length];
  }
  return out;
}

// One draft copy: its display label, the id its folder is named after, an
// optional per-copy run override (`override === null` means the copy runs the
// shared default below), and the project it's duplicated from — the source
// itself, or the same project on another connected Mac.
interface CopyDraft {
  label: string;
  about: string;
  folderId: string;
  override: CopyOverride | null;
  target: string;
  // The model its agent starts with when it runs the shared default; an empty
  // pick launches exactly what run #1 did.
  model: ModelPick;
}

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
  // Index-aligned with `labels`: the project each copy is duplicated FROM (a
  // local name or a prefixed peer name), so a copy can be created on whichever
  // Mac already has the project. No files ever move between machines.
  targetsPerCopy: string[];
  groupName: string;
  // The issue new worktrees start from.
  issue?: IssueStart;
  // Show run #1 and the copies next to each other as the copies land.
  sideBySide: boolean;
  sideBySideLayout: SideBySideLayout;
}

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
  onCancel: () => void;
  onConfirm: (count: number, opts: BulkDuplicateOptions) => void;
}

export function BulkDuplicateDialog({
  open,
  project,
  mode: duplicateMode,
  remote = false,
  folderNames,
  seed,
  onCancel,
  onConfirm,
}: BulkDuplicateDialogProps) {
  const seeded = seed !== undefined;
  const [copies, setCopies] = useState<CopyDraft[]>([
    { label: "", about: "", folderId: "", override: null, target: "", model: EMPTY_PICK },
  ]);
  const count = copies.length;
  // The shared default applied to every copy that doesn't override it.
  const [mode, setMode] = useState<RunMode>("none");
  const [actionName, setActionName] = useState("");
  const [command, setCommand] = useState("");
  const [composer, setComposer] = useState<ComposerValue>(EMPTY_COMPOSER);
  // Which copy's override editor is expanded (`null` = none).
  const [editing, setEditing] = useState<number | null>(null);
  const [excludeUncommitted, setExcludeUncommitted] = useState(false);
  const [reinstallDeps, setReinstallDeps] = useState(false);
  const [pullLatest, setPullLatest] = useState(true);
  const [sideBySide, setSideBySide] = useState(true);
  const [sideBySideLayout, setSideBySideLayout] = useState<SideBySideLayout>("columns");
  const [groupName, setGroupName] = useState("");
  // Whether the folder-name autocomplete suggestions are showing.
  const [folderOpen, setFolderOpen] = useState(false);
  // Persisted open/closed state of the collapsible cards (collapsed by default).
  const [runOpen, setRunOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  // Bumped each time the dialog opens. Keys the shared prompt composer so it
  // remounts against the freshly reset state below — the dialog can stay mounted
  // across open/close (Sidebar's Duplicate), and without this a reopened field
  // would keep seeding from the previous session's retained draft.
  const [openSession, setOpenSession] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const { issue, reading: readingIssue, pick: pickWorktreeIssue, clear: clearWorktreeIssue } = useWorktreeIssue(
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
    setOpenSession((n) => n + 1);
  };

  // Every place this project already exists — here and on connected Macs with a
  // same-named project. A copy targeted at another Mac is created THERE by
  // duplicating that Mac's own project; no files ever move between machines.
  const projects = useAppStore((s) => s.projects);
  const scripts = useCopyScripts(open ? (project?.name ?? "") : "");
  const savingScripts = useRef(false);
  const projectDisplay = project
    ? projectDisplayName(project, findParentProject(project, projects))
    : "";

  // Default each label to the name the copy shows in the sidebar: the
  // original's display name plus the copy's folder id (ProjectNameDisplay), so
  // the field shows the copy's name rather than the original's. Editing the
  // label only renames it in lpm; the folder keeps the id. The focused field
  // selects just the random suffix (focusLabelSuffix) so typing swaps it for a
  // meaningful name while keeping the project prefix.
  const baseName = project?.parentName || project?.name || "";
  const baseProject = projects.find((p) => p.name === baseName);
  const base = baseProject?.label || stripMarker(baseName);
  const defaultLabel = (folderId: string) => (base ? `${base}-${folderId}` : "");
  const newCopy = (): CopyDraft => {
    const folderId = randomId6();
    return {
      label: defaultLabel(folderId),
      about: "",
      folderId,
      override: null,
      target: project?.name ?? "",
      model: EMPTY_PICK,
    };
  };
  // Shown as run #1 in the seeded (composer) flow — the current project runs the
  // prompt in place, so it's listed above the fresh copies rather than created.
  const currentName = projectDisplay || "This project";

  // The full action tree drives the picker (it drills into menus / split
  // buttons); the flattened runnable set is for "is anything runnable?" checks,
  // default seeding, and resolving the selected action by name.
  const actionTree = project?.actions ?? [];
  const runnableActions = flattenRunnableActions(actionTree);

  const { state: peerState } = usePeerState();
  const hostFolders = useHostFolders((s) => s.bySlug);
  const sourceName = project?.name ?? "";
  const rawName = stripMarker(sourceName);
  const targets = useMemo<CopyTargetOption[]>(() => {
    if (!sourceName) return [];
    const out: CopyTargetOption[] = [];
    if (projects.some((p) => !isPeerName(p.name) && p.name === rawName)) {
      out.push({ name: rawName, label: MACHINE.ThisMachine });
    }
    for (const peer of peerState.peers) {
      if (!peer.connected) continue;
      const match = projects.find(
        (p) => peerSlugOf(p.name) === peer.slug && stripMarker(p.name) === rawName,
      );
      if (match) out.push({ name: match.name, label: peer.alias || peer.host });
    }
    if (!out.some((t) => t.name === sourceName)) {
      const slug = peerSlugOf(sourceName);
      const peer = peerState.peers.find((p) => p.slug === slug);
      out.unshift({
        name: sourceName,
        label: slug ? peer?.alias || peer?.host || `Connected ${MACHINE.noun}` : MACHINE.ThisMachine,
      });
    }
    return out;
  }, [projects, peerState.peers, sourceName, rawName]);
  const showTargets = targets.length > 1;

  // A Mac can disconnect while the dialog is open, removing its entry from
  // `targets` — remap any copy still pointing at it back to the source location
  // so a stale target is never submitted (and the select never renders a value
  // outside its options).
  useEffect(() => {
    if (!sourceName || targets.length === 0) return;
    const valid = new Set(targets.map((t) => t.name));
    const fallback = valid.has(sourceName) ? sourceName : targets[0].name;
    setCopies((prev) =>
      prev.some((c) => c.target !== "" && !valid.has(c.target))
        ? prev.map((c) =>
            c.target !== "" && !valid.has(c.target) ? { ...c, target: fallback } : c,
          )
        : prev,
    );
  }, [targets, sourceName]);

  useEffect(() => {
    if (!open) return;
    const s = getSettings();
    // Restore the last "run on the copy" choice, but only land on Action when
    // this project has runnable actions, and only keep a saved action that's
    // still offered — otherwise fall back to the first one.
    const savedAction =
      runnableActions.find((a) => a.name === s.duplicateActionName)?.name ??
      runnableActions[0]?.name ??
      "";
    const savedMode: RunMode =
      s.duplicateRunMode === "action" && runnableActions.length > 0
        ? "action"
        : s.duplicateRunMode === "command"
          ? "command"
          : "none";
    // Seed the copy count from the menu's counter (clamped), else one copy.
    const initialCount = seed?.count ? clamp(seed.count) : 1;
    setCopies(Array.from({ length: initialCount }, newCopy));
    // Prefer running the originating action (a clean, re-resolved command per
    // copy) over replaying the raw launch command; fall back to the saved mode
    // when nothing is seeded.
    const seededMode: RunMode = seed?.actionName
      ? "action"
      : seed?.command !== undefined
        ? "command"
        : savedMode;
    setMode(seededMode);
    setActionName(seed?.actionName ?? savedAction);
    setCommand(seed?.command ?? s.duplicateCommand ?? "");
    setComposer(seed?.prompt ?? EMPTY_COMPOSER);
    clearWorktreeIssue();
    issuePrompt.current = "";
    setEditing(null);
    setExcludeUncommitted(s.duplicateExcludeUncommitted ?? false);
    setReinstallDeps(s.duplicateReinstallDeps ?? false);
    setPullLatest(s.duplicatePullLatest ?? true);
    setSideBySide(s.runInDuplicatesSideBySide ?? true);
    setSideBySideLayout(s.runInDuplicatesLayout ?? "columns");
    setGroupName("");
    setFolderOpen(false);
    // A composer-seeded run stays collapsed — its target/prompt are already set
    // and summarized in the section header, so the dialog opens uncluttered.
    setRunOpen(seeded ? false : (s.duplicateRunSectionOpen ?? false));
    setOptionsOpen(s.duplicateOptionsSectionOpen ?? false);
    setOpenSession((n) => n + 1);
  }, [open, project?.name]);

  const toggleRunOpen = () => {
    const next = !runOpen;
    setRunOpen(next);
    saveSettings({ duplicateRunSectionOpen: next });
  };
  const toggleOptionsOpen = () => {
    const next = !optionsOpen;
    setOptionsOpen(next);
    saveSettings({ duplicateOptionsSectionOpen: next });
  };

  const clamp = (n: number) => Math.min(MAX_COUNT, Math.max(MIN_COUNT, n));

  // Keep one draft per copy: grow with fresh default-named, default-running
  // copies, shrink by trimming, and preserve copies the user already tuned.
  const changeCount = (next: number) => {
    const n = clamp(next);
    setCopies((prev) => {
      if (n <= prev.length) {
        const trimmed = prev.slice(0, n);
        // A single copy has no per-copy override UI, so drop any override left
        // over from a higher count — otherwise it would silently still apply.
        return n === 1 && trimmed[0]?.override
          ? [{ ...trimmed[0], override: null }]
          : trimmed;
      }
      const out = prev.slice();
      while (out.length < n) out.push(newCopy());
      return out;
    });
    setEditing((e) => (e !== null && e >= n ? null : e));
  };

  const setLabelAt = (i: number, value: string) =>
    setCopies((prev) =>
      prev.map((c, idx) => (idx === i ? { ...c, label: value } : c)),
    );

  const setAboutAt = (i: number, about: string) =>
    setCopies((prev) => prev.map((c, idx) => (idx === i ? { ...c, about } : c)));

  const setModelAt = (i: number, model: ModelPick) =>
    setCopies((prev) =>
      prev.map((c, idx) => (idx === i ? { ...c, model } : c)),
    );

  const setTargetAt = (i: number, target: string) =>
    setCopies((prev) =>
      prev.map((c, idx) => (idx === i ? { ...c, target } : c)),
    );

  const setOverrideAt = (i: number, override: CopyOverride | null) =>
    setCopies((prev) =>
      prev.map((c, idx) => (idx === i ? { ...c, override } : c)),
    );

  const patchOverrideAt = (i: number, patch: Partial<CopyOverride>) =>
    setCopies((prev) =>
      prev.map((c, idx) =>
        idx === i && c.override
          ? { ...c, override: { ...c.override, ...patch } }
          : c,
      ),
    );

  // Switch a copy between inheriting the default and an explicit override. A
  // fresh override seeds from the default's action/command so the user starts
  // from a sensible base, with a clean (text-only) prompt.
  const pickCopyMode = (i: number, next: CopyRunMode) => {
    if (next === "default") return setOverrideAt(i, null);
    setCopies((prev) =>
      prev.map((c, idx) => {
        if (idx !== i) return c;
        const seeded: CopyOverride = c.override
          ? { ...c.override, mode: next }
          : { mode: next, actionName, command, prompt: EMPTY_COMPOSER };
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
  const noun = single ? item : isWorktree ? "worktrees" : "copies";
  const copyRef = single ? `the ${item}` : `each ${item}`;
  // With a per-copy Mac picker the dialog's "remote-ness" is per copy; without
  // one it falls back to the source-level `remote` prop.
  const targetOf = (c: CopyDraft) => c.target || sourceName;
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
  const imagesPending =
    composer.pending || copies.some((c) => c.override?.prompt.pending);

  // When the "Run on each copy" section resolves to an actual task, the confirm
  // button leads with that action ("Run on …"); with nothing to run it's just
  // "Create …". Mirrors taskFrom so the verb matches what will actually happen.
  const defaultRuns =
    (mode === "action" && actionName.trim().length > 0) ||
    (mode === "command" && command.trim().length > 0);
  const confirmLabel = imagesPending
    ? "Attaching images…"
    : readingIssue
      ? "Reading the issue…"
      : seeded
      ? `Run ${count + 1} in parallel`
      : defaultRuns
        ? single
          ? `Run on the ${item}`
          : `Run on ${count} ${noun}`
        : `Create ${count} ${noun}`;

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

  // Existing folders that match what's typed (all of them when blank), minus an
  // exact match so the list disappears once a name is fully entered.
  const folderQuery = trimmedGroup.toLowerCase();
  const folderSuggestions = folderOptions.filter((n) => {
    const ln = n.toLowerCase();
    return ln.includes(folderQuery) && ln !== folderQuery;
  });

  // The prompt is a task for an AI agent, so only show it when the run target
  // actually launches one (claude / codex / …) — a non-agent action or command
  // has nothing to type a prompt into.
  const promptTargetCmd =
    mode === "action"
      ? runnableActions.find((a) => a.name === actionName)?.cmd
      : mode === "command"
        ? command
        : undefined;
  const promptCli = detectAICLI(promptTargetCmd);
  const showPrompt = promptCli !== null;
  // Racing models: each run can start its agent on its own model when the
  // shared run launches Claude Code or Codex.
  const launchCli = seeded ? switchableCLI(promptCli) : null;
  const currentModel = launchCli && seed?.currentPick ? pickSummary(launchCli, seed.currentPick) : "";

  // Recaps shown in each collapsed section's header.
  const selectedAction = findActionByPath(actionTree, actionName);
  const runSummary =
    mode === "none"
      ? "Nothing"
      : mode === "command"
        ? "Command"
        : selectedAction?.label || selectedAction?.name || "Action";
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
    const agent = showPrompt ? undefined : runnableActions.find((a) => detectAICLI(a.cmd));
    if (agent) {
      setMode("action");
      setActionName(agent.name);
    }
    setRunOpen(true);
    pickWorktreeIssue(next);
  };
  const clearIssue = () => {
    clearWorktreeIssue();
    if (issuePrompt.current) replaceIssuePrompt("");
  };

  const pickMode = (next: RunMode) => {
    setMode(next);
    if (next === "action" && !actionName && runnableActions.length > 0) {
      setActionName(runnableActions[0].name);
    }
  };

  // The seed is typed into the terminal as one line then submitted, so flatten
  // its newlines to spaces.
  const flatten = (text: string): string =>
    text
      .replace(/\s*\n\s*/g, " ")
      .replace(/[ \t]{2,}/g, " ")
      .trim();

  // Resolve the composer's `[Image #N]` tokens for delivery once the copy's
  // agent is ready. A text-only prompt is one flattened line; with images the
  // seed becomes ordered paste parts — each image path is its own space-padded
  // part, bare unless it needs quoting, so the agent lifts it into an image the
  // same way a manual composer send does, instead of it arriving as quoted text.
  const composerSeed = (value: ComposerValue): string | string[] | undefined => {
    const byToken = new Map(value.images.map((im) => [im.token, im.path]));
    const segments = splitByImageTokens(value.text);
    const hasImages = segments.some((s) => s.image !== null && byToken.has(s.image));
    if (!hasImages) {
      return flatten(value.text.replace(/\[Image #\d+\]/g, "")) || undefined;
    }
    const parts = segments
      .map((s) => {
        if (s.image === null) return flatten(s.text);
        const path = byToken.get(s.image);
        return path ? ` ${quoteImagePathForPaste(path)} ` : "";
      })
      .filter((p) => p.trim().length > 0);
    return parts.length ? parts : undefined;
  };

  const taskFrom = (
    m: RunMode,
    act: string,
    cmd: string,
    seed: string | string[] | undefined,
  ): SpawnTask[] => {
    if (m === "action" && act)
      return [{ kind: "action", actionName: act, prompt: seed }];
    if (m === "command" && cmd.trim())
      return [{ kind: "command", command: cmd.trim(), prompt: seed }];
    return [];
  };

  const buildTasksPerCopy = (): SpawnTask[][] => {
    const defaultTask = taskFrom(
      mode,
      actionName,
      command,
      showPrompt ? composerSeed(composer) : undefined,
    );
    return copies.map((c) => {
      if (c.override)
        return taskFrom(
          c.override.mode,
          c.override.actionName,
          c.override.command,
          composerSeed(c.override.prompt),
        );
      return launchCli ? defaultTask.map((t) => ({ ...t, launchModel: c.model })) : defaultTask;
    });
  };

  const overrideSummary = (override: CopyOverride | null): string => {
    if (!override) return "Default";
    if (override.mode === "none") return "Nothing";
    if (override.mode === "command") return "Command";
    const a = findActionByPath(actionTree, override.actionName);
    return `Action: ${a?.label || a?.name || override.actionName || "—"}`;
  };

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
      // An untouched label is left unset, so the copy keeps following the
      // original's name.
      labels: copies.map((c) => {
        const label = c.label.trim();
        return label === defaultLabel(c.folderId) ? "" : label;
      }),
      abouts: copies.map((c) => c.about),
      folderIds: copies.map((c) => c.folderId),
      tasksPerCopy: buildTasksPerCopy(),
      targetsPerCopy: copies.map((c) => {
        const t = targetOf(c);
        return valid.size === 0 || valid.has(t) ? t : fallback;
      }),
      groupName: single || !anyGroupableCopy ? "" : trimmedGroup,
      issue: issue ? { number: issue.number, title: issue.title } : undefined,
      sideBySide: seeded && sideBySide,
      sideBySideLayout,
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

  const runOptions: { value: RunMode; label: string; disabled?: boolean }[] = [
    { value: "none", label: "Nothing" },
    {
      value: "action",
      label: "Action",
      disabled: runnableActions.length === 0,
    },
    { value: "command", label: "Command" },
  ];

  return (
    <Modal
      open={open}
      onClose={onCancel}
      ref={contentRef}
      backdrop={false}
      draggable
      zIndexClassName="z-[60]"
      contentClassName="flex max-h-[85vh] w-[min(680px,92vw)] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div
        data-modal-drag-handle
        className="flex shrink-0 items-start gap-3 px-6 pb-1 pt-6"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-cyan)]/10 text-[var(--accent-cyan)] ring-1 ring-inset ring-[var(--accent-cyan)]/20">
          {isWorktree ? (
            <GitBranch size={18} />
          ) : (
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="8" y="8" width="12" height="12" rx="2" />
              <path d="M4 16V6a2 2 0 0 1 2-2h10" />
            </svg>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-tight text-[var(--text-primary)]">
            {isWorktree ? "New worktree" : "Duplicate"}
          </h3>
          <p className="mt-1 text-[12px] leading-snug text-[var(--text-muted)]">
            {isWorktree
              ? "Create linked Git worktrees for "
              : "Create standalone copies of "}
            <span className="font-mono text-[var(--text-secondary)]">
              {projectDisplay}
            </span>{" "}
            to run agents or services in parallel.
          </p>
          {isWorktree && !notGitRepo && (
            <p className="mt-1 text-[12px] leading-snug text-[var(--text-muted)]">
              Creates a branch from the current commit and shares Git history.
              Uncommitted files stay behind, and ignored ones only come along when
              ticked under Options; the project root must be the Git root.
            </p>
          )}
          {notGitRepo && (
            <p className="mt-1 text-[12px] leading-snug text-[var(--accent-red)]">
              {projectDisplay} isn't a Git repository, so it can't have worktrees.
              Use Duplicate for a standalone copy instead.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close"
          className="-mr-1 -mt-1 ml-auto shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X size={16} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 pb-6 pt-5">
        <div className={CARD_CLASS}>
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <span className={SECTION_LABEL}>
              {seeded ? "Parallel runs" : isWorktree ? "Worktrees" : "Copies"}
            </span>
            <div className="inline-flex items-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]">
              <button
                type="button"
                onClick={() => changeCount(count - 1)}
                disabled={count <= MIN_COUNT}
                className="flex h-8 w-8 items-center justify-center text-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
                aria-label={seeded ? "Fewer runs" : "Fewer copies"}
              >
                −
              </button>
              <input
                value={seeded ? count + 1 : count}
                onChange={(e) => {
                  const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
                  if (!Number.isNaN(n)) changeCount(seeded ? n - 1 : n);
                }}
                inputMode="numeric"
                aria-label={seeded ? "Number of parallel runs" : "Number of copies"}
                className="h-8 w-11 border-x border-[var(--border)] bg-transparent text-center text-[13px] font-semibold tabular-nums text-[var(--text-primary)] outline-none"
              />
              <button
                type="button"
                onClick={() => changeCount(count + 1)}
                disabled={count >= MAX_COUNT}
                className="flex h-8 w-8 items-center justify-center text-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
                aria-label={seeded ? "More runs" : "More copies"}
              >
                +
              </button>
            </div>
          </div>

          <div className="border-t border-[var(--border)] px-4 py-3">
            {!seeded && single ? (
              <div>
                <div className="flex items-center gap-3">
                  <span className={`${SECTION_LABEL} w-11 shrink-0`}>Label</span>
                  <input
                    value={copies[0]?.label ?? ""}
                    onChange={(e) => setLabelAt(0, e.target.value)}
                    ref={focusLabelSuffix}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    placeholder="Auto-named"
                    className={`${FIELD_CLASS} h-9 flex-1 px-3`}
                  />
                  {showTargets && (
                    <CopyMacSelect
                      options={targets}
                      value={copies[0] ? targetOf(copies[0]) : sourceName}
                      onChange={(v) => setTargetAt(0, v)}
                    />
                  )}
                </div>
                <div className="mt-2 flex items-start gap-3">
                  <span className={`${SECTION_LABEL} w-11 shrink-0 pt-2`}>About</span>
                  <div className="min-w-0 flex-1">
                    <AboutField
                      value={copies[0]?.about ?? ""}
                      onChange={(v) => setAboutAt(0, v)}
                      ariaLabel="About"
                    />
                  </div>
                </div>
                <p className={`mt-2 ${HELPER_TEXT}`}>
                  A label to recognize the {item} by. It starts as the project's
                  name and the {item}'s id; type over it to call the {item} something
                  else. The About says what it's for, and its links show as icons
                  beside the name in the sidebar.
                  {showTargets &&
                    anyRemoteCopy &&
                    ` The copy is created on the chosen ${MACHINE.noun}, from its own copy of the project.`}
                </p>
              </div>
            ) : (
              <div>
                {!single && anyGroupableCopy && (
                  <div className="relative">
                    <Folder
                      size={14}
                      className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${
                        hasGroup
                          ? "text-[var(--accent-cyan)]"
                          : "text-[var(--text-muted)]"
                      }`}
                    />
                    <input
                      value={groupName}
                      onChange={(e) => {
                        setGroupName(e.target.value);
                        setFolderOpen(true);
                      }}
                      onFocus={() => setFolderOpen(true)}
                      onBlur={() => setFolderOpen(false)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape" && folderOpen) {
                          e.stopPropagation();
                          setFolderOpen(false);
                        }
                      }}
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                      placeholder="Folder name (optional)"
                      className={`${FIELD_CLASS} h-9 pl-9 pr-3`}
                    />

                    {folderOpen && folderSuggestions.length > 0 && (
                      <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-44 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] p-1 shadow-2xl">
                        {folderSuggestions.map((n) => (
                          <button
                            key={n}
                            type="button"
                            // Keep the input focused so the click lands before blur.
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setGroupName(n);
                              setFolderOpen(false);
                            }}
                            title={n}
                            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          >
                            <Folder
                              size={13}
                              className="shrink-0 text-[var(--text-muted)]"
                            />
                            <span className="min-w-0 flex-1 truncate">{n}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className={`space-y-1.5 ${!single ? "mt-3" : ""}`}>
                  {seeded && (
                    <div className="grid grid-cols-[1rem_1fr_6.5rem] items-center gap-2.5">
                      <span className="text-right text-[12px] tabular-nums text-[var(--text-muted)]">
                        1
                      </span>
                      <div className="flex h-9 min-w-0 items-center gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg-secondary)]/40 px-3">
                        <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-secondary)]">
                          {currentName}
                        </span>
                        {currentModel && (
                          <span className="shrink-0 text-[12px] text-[var(--text-muted)]">
                            {currentModel}
                          </span>
                        )}
                      </div>
                      <span className="text-right text-[12px] font-medium text-[var(--text-muted)]">
                        Current
                      </span>
                    </div>
                  )}
                  {copies.map((copy, i) => (
                    <CopyRow
                      key={i}
                      index={seeded ? i + 1 : i}
                      label={copy.label}
                      onLabelChange={(value) => setLabelAt(i, value)}
                      about={copy.about}
                      onAboutChange={(value) => setAboutAt(i, value)}
                      override={copy.override}
                      summary={overrideSummary(copy.override)}
                      expanded={editing === i}
                      onToggleExpand={() =>
                        setEditing(editing === i ? null : i)
                      }
                      actions={actionTree}
                      onChangeMode={(m) => pickCopyMode(i, m)}
                      onPatchOverride={(patch) => patchOverrideAt(i, patch)}
                      targets={showTargets ? targets : undefined}
                      target={targetOf(copy)}
                      onTargetChange={(v) => setTargetAt(i, v)}
                      history={composerHistory}
                      aiCwd={aiCwd}
                      autoFocus={i === 0}
                      modelSelect={
                        launchCli && !copy.override ? (
                          <RunModelSelect
                            cli={launchCli}
                            value={copy.model}
                            onChange={(pick) => setModelAt(i, pick)}
                          />
                        ) : undefined
                      }
                    />
                  ))}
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
          <WorktreeIssueRow
            key={openSession}
            root={project.root}
            issue={issue}
            reading={readingIssue}
            onPick={pickIssue}
            onClear={clearIssue}
          />
        )}

        <CollapsibleSection
          title={single ? `Run on the ${item}` : `Run on each ${item}`}
          open={runOpen}
          onToggle={toggleRunOpen}
          summary={runSummary}
        >
          <div className="px-4 py-3">
            <SegmentedControl
              value={mode}
              options={runOptions}
              onChange={pickMode}
              fullWidth
            />

            {mode === "action" && (
              <div className="field-reveal">
                <ActionPicker
                  actions={actionTree}
                  value={actionName}
                  onChange={setActionName}
                />
              </div>
            )}

            {mode === "command" && (
              <div className="mt-2 field-reveal">
                <ShellCommandInput
                  value={command}
                  onChange={setCommand}
                  autoFocus
                />
              </div>
            )}

            {mode !== "none" && (
              <>
                <p className={`mt-1.5 ${HELPER_TEXT}`}>
                  {mode === "command"
                    ? `Runs in a terminal on ${copyRef} as soon as it's created.`
                    : `Starts on ${copyRef} in the background as soon as it's created.`}
                </p>

                {showPrompt && (
                  <div className="mt-3 field-reveal">
                    <InputComposer
                      key={openSession}
                      onChange={setComposer}
                      defaultValue={composer}
                      placeholder="Type a task for an AI agent, and paste or attach images…"
                      history={composerHistory}
                      aiCwd={aiCwd}
                    />
                    <p className={`mt-1.5 ${HELPER_TEXT}`}>
                      Sent to {copyRef}'s terminal once it's ready. Leave blank
                      to send nothing.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </CollapsibleSection>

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
          className="rounded-lg bg-[var(--text-primary)] px-4 py-2 text-[13px] font-medium text-[var(--bg-primary)] shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
