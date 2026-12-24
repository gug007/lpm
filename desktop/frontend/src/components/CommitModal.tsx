import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "../notifications/toast";
import { Modal } from "./ui/Modal";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import {
  XIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  LayersIcon,
  ClipboardIcon,
} from "./icons";
import { AIPickerButton } from "./ui/AIPickerButton";
import {
  GenerateCommitMessage,
  GitChangedFiles,
  GitDiscardFiles,
  GitPush,
} from "../../bridge/commands";
import { main } from "../../bridge/models";
import { useOutsideClick } from "../hooks/useOutsideClick";
import { aiRunPick, useAIPicker } from "../hooks/useAIPicker";
import { useAILimit } from "../hooks/useAILimit";
import { aiLimitStop, type AIRetry } from "../aiLimit";
import { AILimitStrip } from "./AILimitStrip";
import { AIAccountMenuSection } from "./ui/AIAccountMenuSection";
import { AIRetryNoteLine } from "./AIRetryNoteLine";
import { useCommitFiles } from "../hooks/useCommitFiles";
import { useSelectedLineCounts } from "../hooks/useSelectedLineCounts";
import { LineCounts } from "./LineCounts";
import { createAIGeneration, isCanceledError, useAIGeneration } from "../hooks/useAIGeneration";
import { getSettings, saveSettings, useSettingsStore } from "../store/settings";
import { DEFAULT_PUSH_CONFIG, pushFlags } from "../gitOptions";
import { runAutoCommit } from "../autoCommit";
import { pullAndPush, toastPushError } from "../gitPushErrors";
import { announcePush } from "../pushNextSteps";
import {
  ChangedFilesTree,
  TriStateCheckbox,
  checkState,
} from "./ChangedFilesTree";
import { SideBySideDiffModal } from "./SideBySideDiffModal";
import { ConflictNotice } from "./ConflictNotice";
import { Tooltip } from "./ui/Tooltip";
import { InstructionsChip } from "./InstructionsChip";
import { CommitSplitView } from "./CommitSplitView";
import { useCommitSplit } from "../hooks/useCommitSplit";
import { useSecretCheck } from "../hooks/useSecretCheck";
import { SecretFindingsPanel } from "./SecretFindingsPanel";
import { DISCARD_KEPT_TEXT, announceDiscard } from "../gitDiscardUndo";
import type { HistoryCommit } from "../gitHistory";
import { clearCommitDraft, commitDraft, saveCommitDraft } from "../store/commitDrafts";
import { useCommitAmend } from "../hooks/useCommitAmend";
import { CommitDraftNote } from "./CommitDraftNote";
import { CommitAmendToggle } from "./CommitAmendToggle";
import { commitChecked } from "../commitHook";
import { useCommitHookFailure } from "../hooks/useCommitHookFailure";
import { CommitHookPanel } from "./CommitHookPanel";

type ChangedFile = main.ChangedFile;

const MSG_MAX_HEIGHT = { maxHeight: "calc(5 * 1.5em + 1rem)" };
const TASK_MAX_HEIGHT = { maxHeight: "calc(6 * 1.5em)" };

interface CommitModalProps {
  open: boolean;
  projectName: string;
  projectPath: string;
  onClose: () => void;
  onCommitted: () => void;
  /** The last commit while it can still be amended, else null. */
  lastCommit?: HistoryCommit | null;
}

export function CommitModal({
  open,
  projectName,
  projectPath,
  onClose,
  onCommitted,
  lastCommit = null,
}: CommitModalProps) {
  const changes = useCommitFiles(projectPath);
  const { files, selected, partial, picks, expanded, selectFiles, refresh: refreshFiles } = changes;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<false | "commit" | "push" | "discard">(
    false,
  );
  const [loading, setLoading] = useState(false);
  const [confirmDiscardPath, setConfirmDiscardPath] = useState<string | null>(
    null,
  );
  const [confirmDiscardFolder, setConfirmDiscardFolder] = useState<{
    name: string;
    paths: string[];
  } | null>(null);
  const gen = useAIGeneration(projectName);
  const generating = gen.generating;
  const ai = useAIPicker(open, projectName);
  const limit = useAILimit(ai.aiCLIs);
  const split = useCommitSplit(projectName, projectPath, gen, ai);
  const [commitMenuOpen, setCommitMenuOpen] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [taskDescription, setTaskDescription] = useState("");
  const msgRef = useRef<HTMLTextAreaElement>(null);
  const contextRef = useRef<HTMLTextAreaElement>(null);
  const filesListRef = useRef<HTMLDivElement>(null);
  const commitMenuRef = useOutsideClick<HTMLDivElement>(
    () => setCommitMenuOpen(false),
    commitMenuOpen,
  );
  const autoGenerate = useSettingsStore((s) => s.autoGenerateCommitMessage ?? false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const loadedForOpen = useRef(false);
  const genPromise = useRef<Promise<string> | null>(null);
  const lineCounts = useSelectedLineCounts(projectPath, files, selected, picks);
  const selectedLines = lineCounts.selected;
  const secrets = useSecretCheck(projectPath, open, selected);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const amend = useCommitAmend(open, lastCommit, message, setMessage);
  const hook = useCommitHookFailure(open, projectName);

  const editMessage = (text: string) => {
    setMessage(text);
    if (!amend.on) saveCommitDraft(projectPath, text);
  };

  const clearDraft = () => {
    setMessage("");
    setDraftSavedAt(null);
    clearCommitDraft(projectPath);
    msgRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    loadedForOpen.current = false;
    const draft = commitDraft(projectPath);
    setMessage(draft?.message ?? "");
    setDraftSavedAt(draft?.savedAt ?? null);
    changes.clear();
    setReviewOpen(false);
    setCollapsed(new Set());
    setShowContext(false);
    setTaskDescription("");
    limit.begin();
    split.setGroups(null);
    setLoading(true);
    GitChangedFiles(projectPath)
      .then((f) => {
        if (cancelled) return;
        changes.fill(f || []);
        loadedForOpen.current = true;
      })
      .catch(() => {})
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setTimeout(() => msgRef.current?.focus(), 50);
      });
    return () => {
      cancelled = true;
    };
  }, [open, projectPath]);

  const autoGenTriggered = useRef(false);

  useEffect(() => {
    if (!open) {
      autoGenTriggered.current = false;
      return;
    }
    if (autoGenTriggered.current || !autoGenerate) return;
    if (!loadedForOpen.current || loading || files.length === 0) return;
    if (!ai.anyAvailable) return;
    if (message.trim()) {
      autoGenTriggered.current = true;
      return;
    }
    autoGenTriggered.current = true;
    generateMessage();
  }, [open, loading, files, ai.anyAvailable, autoGenerate]);

  useEffect(() => {
    const el = msgRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [message]);

  useEffect(() => {
    const el = contextRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [taskDescription, showContext]);

  const toggleCollapse = (path: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const runDiscard = async (op: () => Promise<unknown>, successMsg: string) => {
    if (busy) return;
    setBusy("discard");
    try {
      const kept = await op();
      await changes.reload();
      onCommitted();
      announceDiscard(projectPath, kept, successMsg, () => {
        refreshFiles();
        onCommitted();
      });
    } catch (err) {
      toast.error(`Discard failed: ${err}`);
    } finally {
      setBusy(false);
    }
  };

  const discardPath = (path: string) =>
    runDiscard(() => GitDiscardFiles(projectPath, [path]), `Discarded ${path}`);

  const discardFolder = (name: string, paths: string[]) =>
    runDiscard(
      () => GitDiscardFiles(projectPath, paths),
      `Discarded ${paths.length} file${paths.length !== 1 ? "s" : ""} in ${name}`,
    );

  // `retry` is a run after a limit: on another account, or with another agent
  // or model.
  const generateMessage = async (retry?: AIRetry) => {
    if (generating || selected.size === 0) return;
    if (!retry) limit.begin();
    const pick = aiRunPick(ai, retry);
    if (pick.account) gen.onAccount(pick.account);
    const { files: whole, parts } = changes.contents();
    const p = gen.run((genId) =>
      GenerateCommitMessage(
        projectName,
        projectPath,
        pick.cli,
        pick.model,
        pick.effort,
        pick.fast,
        whole,
        taskDescription.trim(),
        genId,
        parts,
      ),
    );
    genPromise.current = p;
    try {
      const msg = await p;
      if (msg) editMessage(msg);
      else toast.error("AI sent back no message. Try again.");
      limit.done();
    } catch (err) {
      if (isCanceledError(err) || limit.fail(err, (r) => void generateMessage(r))) return;
      toast.error(`AI generate failed: ${err}`);
      void changes.openMoved();
    } finally {
      if (genPromise.current === p) genPromise.current = null;
    }
  };

  // Leaving the modal shouldn't strand a run: stop it first, then close.
  const closeModal = () => {
    gen.cancel();
    onClose();
  };

  const toggleAutoGenerate = () => {
    void saveSettings({ autoGenerateCommitMessage: !autoGenerate });
  };

  const toggleContext = () => {
    setShowContext((prev) => {
      if (!prev) setTimeout(() => contextRef.current?.focus(), 0);
      return !prev;
    });
  };

  const selectedFiles = useMemo(() => Array.from(selected), [selected]);

  const allState = partial.size > 0 ? "some" : checkState(selected.size, files.length);

  const canCommit =
    !busy &&
    !secrets.checking &&
    !generating &&
    message.trim().length > 0 &&
    (selected.size > 0 || amend.on);

  const canAutoCommit =
    !busy && !secrets.checking && autoGenerate && ai.anyAvailable && selected.size > 0;

  const canSplit = !busy && !secrets.checking && !generating && ai.anyAvailable && selected.size >= 2;

  const splitIntoCommits = async (checked = false) => {
    setCommitMenuOpen(false);
    const contents = changes.contents();
    if (!checked && !(await secrets.guard(contents, () => latest.current.splitIntoCommits(true), "Split anyway"))) return;
    void split.plan(contents.files, taskDescription.trim(), setMessage, contents.parts);
  };

  const submit = async (andPush = false, checked = false, skipHooks = false) => {
    if (!canCommit) return;
    const contents = changes.contents();
    if (!checked && !(await secrets.guard(contents, () => latest.current.submit(andPush, true)))) return;
    const { paths, files: whole, parts } = contents;
    setBusy("commit");
    hook.clear();
    const verb = amend.on ? "Amended" : "Committed";
    try {
      const amending = amend.on && amend.commit ? amend.commit.hash : null;
      const trimmed = message.trim();
      const failure = await commitChecked({
        cwd: projectPath,
        message: trimmed,
        files: whole,
        parts,
        amend: amending,
        skipHooks,
      });
      if (failure) {
        const lost = await changes.followHook(failure.changed);
        const changed = failure.changed.filter((path) => !lost.includes(path));
        hook.setStopped({
          failure: { ...failure, changed },
          message: trimmed,
          files: paths,
          partial,
          amend: !!amending,
          andPush,
        });
        return;
      }
      clearCommitDraft(projectPath);
      if (andPush) {
        setBusy("push");
        const pushCfg = getSettings().gitPush ?? DEFAULT_PUSH_CONFIG;
        try {
          await GitPush(projectPath, pushFlags(pushCfg));
          void announcePush(`${verb} and pushed`, projectPath);
        } catch (err) {
          toastPushError(err, `${verb}, but not pushed`, {
            description: String(err),
            pullAndPush: () => void pullAndPush(projectPath),
          });
        }
      } else {
        toast.success(amend.on ? "Amended the last commit" : "Committed successfully");
      }
      onCommitted();
      onClose();
    } catch (err) {
      const what = amend.on ? "Amend" : "Commit";
      toast.error(`${andPush ? `${what} & push` : what} failed: ${err}`);
      await changes.openMoved();
    } finally {
      setBusy(false);
    }
  };

  const submitAuto = async (andPush: boolean, checked = false) => {
    if (!canAutoCommit) return;
    const contents = changes.contents();
    if (!checked && !(await secrets.guard(contents, () => latest.current.submitAuto(andPush, true)))) {
      setCommitMenuOpen(false);
      return;
    }
    const { files: whole, parts, picks: own } = contents;
    const task = taskDescription.trim();
    const existing = message.trim();
    const pending = genPromise.current;
    const picked = { ...ai };
    setCommitMenuOpen(false);
    clearCommitDraft(projectPath);
    // onClose (not closeModal): closeModal cancels the in-flight generation the background flow still needs.
    onClose();
    await runAutoCommit({
      projectName,
      projectPath,
      paths: whole,
      picks: own,
      andPush,
      installed: picked.aiCLIs,
      generate: async (retry) => {
        let msg = retry ? "" : existing;
        if (pending && !retry) {
          try {
            msg = (await pending)?.trim() || msg;
          } catch (err) {
            if (!isCanceledError(err) && !aiLimitStop(err)) throw err;
          }
        }
        if (!msg) {
          const pick = aiRunPick(picked, retry);
          const runner = createAIGeneration(() => projectName);
          if (pick.account) runner.onAccount(pick.account);
          const out = await runner.run((genId) =>
            GenerateCommitMessage(projectName, projectPath, pick.cli, pick.model, pick.effort, pick.fast, whole, task, genId, parts),
          );
          msg = out?.trim() || "";
        }
        return msg;
      },
    });
    onCommitted();
  };

  // "Commit anyway" runs the commit as the dialog is then, not as it was
  // when the check began: a file left out since stays out.
  const latest = useRef({ submit, submitAuto, splitIntoCommits });
  latest.current = { submit, submitAuto, splitIntoCommits };

  // What stopped the commit can open below the fold of a short window.
  const stoppedRef = useRef<HTMLDivElement>(null);
  const stopped = secrets.findings.length > 0 || hook.stopped !== null;
  useEffect(() => {
    if (stopped) stoppedRef.current?.scrollIntoView({ block: "start" });
  }, [stopped]);

  // In a short window the list gives way first, down to a few rows; past that,
  // it and the notes under it scroll, and the buttons stay in view.
  const changesFloor =
    files.length <= 3 && !expanded.path
      ? "shrink-0"
      : files.some((f) => f.status === "conflicted")
        ? "min-h-48"
        : "min-h-28";

  return (
    <>
      <Modal
        open={open}
        onClose={closeModal}
        backdrop={false}
        draggable
        closeOnEscape={!busy && split.busy === false}
        zIndexClassName="z-[60]"
        contentClassName="w-[640px] max-h-[80vh] flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
      >
        <div className={`flex min-h-0 flex-col gap-4 p-5 ${split.groups ? "hidden" : ""}`}>
          <div
            data-modal-drag-handle
            className="-mx-5 -mt-5 flex items-center justify-between px-5 pb-1 pt-5"
          >
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              {amend.on ? "Amend last commit" : "Commit"}
            </h3>
            <button
              onClick={closeModal}
              disabled={!!busy}
              aria-label="Close"
              className="rounded-md p-0.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <XIcon />
            </button>
          </div>

          <div
            className={`relative rounded-xl transition-all ${
              generating
                ? "p-[1px] [background:conic-gradient(from_var(--gradient-angle),#6366f1,#a855f7,#ec4899,#06b6d4,#6366f1)] animate-[gradient-spin_3s_linear_infinite]"
                : "border border-[var(--border)] focus-within:border-[var(--text-muted)]/60"
            }`}
          >
            <div className="flex flex-col rounded-[calc(0.75rem-1px)] bg-[var(--bg-secondary)]">
              <textarea
                ref={msgRef}
                value={message}
                onChange={(e) => editMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
                }}
                placeholder="Describe your changes..."
                disabled={!!busy}
                rows={3}
                style={MSG_MAX_HEIGHT}
                className={`w-full resize-none bg-transparent px-3.5 pt-3 text-sm leading-[1.5] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] disabled:opacity-60 ${
                  ai.anyAvailable ? "pb-1.5" : "pb-3"
                }`}
              />
              {ai.anyAvailable && showContext && (
                <div className="flex items-start gap-2 border-t border-[var(--border)]/70 px-3.5 py-2">
                  <span className="shrink-0 pt-0.5 text-[var(--text-muted)] [&>svg]:h-3.5 [&>svg]:w-3.5">
                    <ClipboardIcon />
                  </span>
                  <textarea
                    ref={contextRef}
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                        submit();
                    }}
                    placeholder="Describe the task to guide the message…"
                    aria-label="Task description"
                    disabled={!!busy}
                    rows={1}
                    style={TASK_MAX_HEIGHT}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    className="w-full resize-none bg-transparent text-[13px] leading-[1.5] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] disabled:opacity-60"
                  />
                  {taskDescription && (
                    <button
                      onClick={() => {
                        setTaskDescription("");
                        contextRef.current?.focus();
                      }}
                      disabled={!!busy}
                      aria-label="Clear task description"
                      className="mt-0.5 shrink-0 rounded p-0.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 [&>svg]:h-3 [&>svg]:w-3"
                    >
                      <XIcon />
                    </button>
                  )}
                </div>
              )}
              {limit.stop && (
                <div className="px-2 pt-1">
                  <AILimitStrip
                    stop={limit.stop}
                    projectName={projectName}
                    installed={ai.aiCLIs}
                    disabled={generating || !!busy}
                    onRetry={(r) => limit.retry(r, (x) => void generateMessage(x))}
                    onDismiss={limit.dismiss}
                  />
                </div>
              )}
              {limit.note && !limit.stop && !generating && (
                <div className="px-3.5 pt-1">
                  <AIRetryNoteLine note={limit.note} onChange={limit.reopen} />
                </div>
              )}
              {ai.anyAvailable && (
                <div className="flex items-center justify-between px-2 pb-2 pt-1">
                  <button
                    onClick={toggleContext}
                    disabled={!!busy || generating}
                    aria-expanded={showContext}
                    className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                      showContext
                        ? "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                    }`}
                  >
                    <span
                      className={`transition-transform [&>svg]:h-3 [&>svg]:w-3 ${
                        showContext ? "rotate-90" : ""
                      }`}
                    >
                      <ChevronRightIcon />
                    </span>
                    Task description
                    {!showContext && taskDescription.trim().length > 0 && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-blue)]" />
                    )}
                  </button>
                  <AIPickerButton
                    onGenerate={() => void generateMessage()}
                    onCancel={gen.cancel}
                    generating={generating}
                    disabled={generating || !!busy || selected.size === 0}
                    title={`Generate with ${ai.cliLabel}`}
                    label="Generate with AI"
                    aiCLIs={ai.aiCLIs}
                    selectedCLI={ai.selectedCLI}
                    selectedModel={ai.selectedModel}
                    selectedEffort={ai.selectedEffort}
                    selectedFast={ai.selectedFast}
                    onSelect={ai.selectAI}
                    onSelectEffort={ai.selectEffort}
                    onSelectFast={ai.selectFast}
                    accountMenu={(close) => (
                      <AIAccountMenuSection
                        projectName={projectName}
                        selected={ai.selectedAccount}
                        onSelect={ai.selectAccount}
                        onClose={close}
                      />
                    )}
                  />
                </div>
              )}
            </div>
          </div>

          {draftSavedAt !== null && !amend.on && message.trim() && (
            <CommitDraftNote savedAt={draftSavedAt} disabled={!!busy} onClear={clearDraft} />
          )}

          <div className="-mx-5 flex min-h-0 flex-col gap-4 overflow-y-auto px-5">
            <div className={`flex flex-col gap-1.5 ${changesFloor}`}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  {files.length > 0 && (
                    <TriStateCheckbox
                      state={allState}
                      onToggle={() =>
                        selectFiles(
                          files.map((f) => f.path),
                          allState !== "all",
                        )
                      }
                      disabled={!!busy}
                      ariaLabel="Select all changes"
                    />
                  )}
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    Changes
                    <span className="ml-1 text-[var(--text-muted)]">
                      {selected.size}/{files.length}
                    </span>
                  </span>
                  {selectedLines && (
                    <span className="flex items-center gap-1 text-xs font-medium tabular-nums">
                      <LineCounts added={selectedLines.added} removed={selectedLines.removed} />
                    </span>
                  )}
                </span>
                {files.length > 0 && (
                  <button
                    onClick={() => setReviewOpen(true)}
                    disabled={!!busy || selected.size === 0}
                    className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-all hover:border-[var(--text-muted)]/40 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:h-3 [&>svg]:w-3"
                  >
                    <LayersIcon />
                    Review Changes
                  </button>
                )}
              </div>

              <ConflictNotice files={files} projectPath={projectPath} />

              <div
                ref={filesListRef}
                className="max-h-[300px] min-h-0 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]"
              >
                {loading && (
                  <div className="py-5 text-center text-xs text-[var(--text-muted)]">
                    Loading...
                  </div>
                )}
                {!loading && files.length === 0 && (
                  <div className="py-5 text-center text-xs text-[var(--text-muted)]">
                    No changes
                  </div>
                )}
                {!loading && files.length > 0 && (
                  <ChangedFilesTree
                    scrollRef={filesListRef}
                    files={files}
                    selected={selected}
                    partial={partial}
                    collapsed={collapsed}
                    expandedFile={expanded.path}
                    diffContent={expanded.diff}
                    diffLoading={expanded.loading}
                    changes={expanded.changes}
                    ticked={changes.ticked}
                    onToggleChange={changes.toggleChange}
                    busy={!!busy}
                    onToggleFile={changes.toggleFile}
                    onSetSelection={selectFiles}
                    onToggleCollapse={toggleCollapse}
                    onClickFile={changes.toggleDiff}
                    onDiscardFile={setConfirmDiscardPath}
                    onDiscardFolder={setConfirmDiscardFolder}
                    lineCounts={lineCounts.byPath}
                  />
                )}
              </div>
            </div>

            <div ref={stoppedRef} className="flex flex-col gap-4 empty:hidden">
              <SecretFindingsPanel
                findings={secrets.findings}
                busy={!!busy}
                anyway={secrets.anyway}
                onLeaveOut={(path) => selectFiles([path], false)}
                onIgnore={secrets.ignore}
                onCommitAnyway={secrets.commitAnyway}
                onDismiss={secrets.dismiss}
              />
              {hook.stopped && (
                <CommitHookPanel
                  failure={hook.stopped.failure}
                  busy={!!busy}
                  fix={hook.fix}
                  onFix={() => {
                    if (!hook.stopped?.amend) clearCommitDraft(projectPath);
                    hook.startFixing();
                    closeModal();
                  }}
                  onRetry={() => void submit(hook.stopped?.andPush, true)}
                  onSkipHooks={() => void submit(hook.stopped?.andPush, true, true)}
                  onDismiss={hook.clear}
                />
              )}
            </div>
          </div>
        </div>

        <div
          className={`flex shrink-0 items-center justify-between border-t border-[var(--border)] px-5 py-3 ${split.groups ? "hidden" : ""}`}
        >
          <span className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
            {canCommit && (
              <kbd className="rounded bg-[var(--bg-hover)] px-1 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                &#8984;&#9166;
              </kbd>
            )}
            {ai.anyAvailable && (
              <Tooltip
                content="Auto-generate commit message on open"
                side="top"
                align="start"
              >
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={autoGenerate}
                    onChange={toggleAutoGenerate}
                    className="accent-[var(--accent-blue)] h-3 w-3"
                  />
                  Auto-generate
                </label>
              </Tooltip>
            )}
            {amend.commit && (
              <CommitAmendToggle
                commit={amend.commit}
                on={amend.on}
                disabled={!!busy || generating}
                onToggle={amend.toggle}
              />
            )}
            <InstructionsChip projectName={projectName} target="commit" backTitle="Commit" />
          </span>
          <div className="flex gap-2">
            <button
              onClick={closeModal}
              disabled={!!busy}
              className="rounded-lg px-3.5 py-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              Cancel
            </button>
            <div ref={commitMenuRef} className="relative flex">
              <button
                onClick={() => submit(false)}
                disabled={!canCommit}
                className="rounded-l-lg bg-[var(--text-primary)] px-4 py-1.5 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90 disabled:opacity-30"
              >
                {busy === "push"
                  ? "Pushing..."
                  : busy === "commit"
                    ? amend.on
                      ? "Amending..."
                      : "Committing..."
                    : secrets.checking
                      ? "Checking..."
                      : amend.on
                        ? "Amend"
                        : "Commit"}
              </button>
              <button
                onClick={() => setCommitMenuOpen(!commitMenuOpen)}
                disabled={!canCommit && !canAutoCommit && !canSplit}
                className="rounded-r-lg border-l border-[var(--bg-primary)]/20 bg-[var(--text-primary)] px-1.5 py-1.5 text-[var(--bg-primary)]/70 transition-all hover:text-[var(--bg-primary)] hover:opacity-90 disabled:opacity-30"
              >
                <ChevronDownIcon />
              </button>
              {commitMenuOpen && (
                <div className="absolute bottom-full right-0 z-10 mb-1 w-48 rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] py-1 shadow-lg">
                  {(
                    [
                      { label: amend.on ? "Amend" : "Commit", push: false },
                      { label: amend.on ? "Amend and Push" : "Commit and Push", push: true },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.label}
                      onClick={() => {
                        setCommitMenuOpen(false);
                        submit(opt.push);
                      }}
                      disabled={!canCommit}
                      className="flex w-full items-center px-3 py-1.5 text-left text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {opt.label}
                    </button>
                  ))}
                  {ai.anyAvailable && !amend.on && (
                    <>
                      <div className="my-1 border-t border-[var(--border)]" />
                      <button
                        onClick={() => void splitIntoCommits()}
                        disabled={!canSplit}
                        title="Group the selected changes into a few commits by topic"
                        className="flex w-full items-center px-3 py-1.5 text-left text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Split into Commits…
                      </button>
                    </>
                  )}
                  {autoGenerate && ai.anyAvailable && !amend.on && (
                    <>
                      <div className="my-1 border-t border-[var(--border)]" />
                      {(
                        [
                          { label: "Auto Commit", push: false },
                          { label: "Auto Commit and Push", push: true },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.label}
                          onClick={() => submitAuto(opt.push)}
                          disabled={!canAutoCommit}
                          className="flex w-full items-center px-3 py-1.5 text-left text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        {split.groups && (
          <CommitSplitView
            split={split}
            onClose={closeModal}
            onDone={() => {
              clearCommitDraft(projectPath);
              onCommitted();
              onClose();
            }}
          />
        )}
      </Modal>
      {createPortal(
        <SideBySideDiffModal
          open={reviewOpen}
          onClose={() => {
            setReviewOpen(false);
            refreshFiles();
          }}
          projectName={projectName}
          projectPath={projectPath}
          selected={selected}
          partial={partial}
          onSetSelection={selectFiles}
        />,
        document.body,
      )}
      <ConfirmDialog
        open={confirmDiscardPath !== null}
        title="Discard changes"
        variant="destructive"
        confirmLabel="Discard"
        disabled={busy === "discard"}
        body={
          <>
            Discard changes to{" "}
            <span className="font-medium text-[var(--text-primary)]">
              {confirmDiscardPath}
            </span>
            ? {DISCARD_KEPT_TEXT}
          </>
        }
        onCancel={() => setConfirmDiscardPath(null)}
        onConfirm={() => {
          const path = confirmDiscardPath;
          setConfirmDiscardPath(null);
          if (path) discardPath(path);
        }}
      />
      <ConfirmDialog
        open={confirmDiscardFolder !== null}
        title="Discard changes"
        variant="destructive"
        confirmLabel="Discard"
        disabled={busy === "discard"}
        body={
          <>
            Discard changes to{" "}
            <span className="font-medium text-[var(--text-primary)]">
              {confirmDiscardFolder?.paths.length} file
              {confirmDiscardFolder?.paths.length !== 1 ? "s" : ""}
            </span>{" "}
            in{" "}
            <span className="font-medium text-[var(--text-primary)]">
              {confirmDiscardFolder?.name}
            </span>
            ? {DISCARD_KEPT_TEXT}
          </>
        }
        onCancel={() => setConfirmDiscardFolder(null)}
        onConfirm={() => {
          const folder = confirmDiscardFolder;
          setConfirmDiscardFolder(null);
          if (folder) discardFolder(folder.name, folder.paths);
        }}
      />
    </>
  );
}
