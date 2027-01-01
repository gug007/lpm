import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "../notifications/toast";
import { Modal } from "./ui/Modal";
import {
  GitAbortMerge,
  GitCommitCount,
  GitDefaultBranch,
  GitFetchAll,
  GitMerge,
  ResolveMergeConflictsWithAI,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { main } from "../../bridge/models";
import { useBranchSearch } from "../hooks/useBranchSearch";
import { useOutsideClick } from "../hooks/useOutsideClick";
import { useAIPicker } from "../hooks/useAIPicker";
import { isCanceledError, useAIGeneration } from "../hooks/useAIGeneration";
import { useMergeConflicts } from "../hooks/useMergeConflicts";
import { useMergeTrial } from "../hooks/useMergeTrial";
import { mergeTitle, needsResolving, remainingFiles } from "../mergeConflicts";
import { aiEffectiveFast } from "../types";
import { branchKey, branchMatches, RemoteBadge } from "./branchUtils";
import { BranchIcon, ChevronDownIcon, CloudBranchIcon, XIcon } from "./icons";
import { relativeTime } from "../relativeTime";
import { MergeConflictsPanel } from "./MergeConflictsPanel";
import { MergeTrialLine } from "./MergeTrialLine";

const MERGE_CONFLICT_PROGRESS_EVENT = "merge-conflict-progress";
const FETCH_DEBOUNCE_MS = 30_000;
const FETCH_MAP_CAP = 50;
const lastFetchAt: Map<string, number> = new Map();

function recordFetch(path: string) {
  lastFetchAt.set(path, Date.now());
  if (lastFetchAt.size > FETCH_MAP_CAP) {
    const oldest = lastFetchAt.keys().next().value;
    if (oldest !== undefined) lastFetchAt.delete(oldest);
  }
}

interface MergeBranchDialogProps {
  open: boolean;
  projectName: string;
  projectPath: string;
  currentBranch: string;
  branches: main.Branch[];
  // A merge is open already, so its conflicts come first.
  mergeOpen?: boolean;
  onClose: () => void;
  onMerged: () => void;
  // In place of saying itself that the open merge is finished.
  onFinished?: () => void;
}

type Mode = "picking" | "conflicts";

export function MergeBranchDialog({
  open,
  projectName,
  projectPath,
  currentBranch,
  branches,
  mergeOpen = false,
  onClose,
  onMerged,
  onFinished,
}: MergeBranchDialogProps) {
  const [mode, setMode] = useState<Mode>("picking");
  const [source, setSource] = useState<main.Branch | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const gen = useAIGeneration(projectName);
  const aiBusy = gen.generating;
  const [progressLine, setProgressLine] = useState("");
  const [commitCount, setCommitCount] = useState<number | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetchTick, setFetchTick] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const initRef = useRef(false);

  const ai = useAIPicker(open, projectName);
  const conflicts = useMergeConflicts(projectPath, open && mode === "conflicts");
  // Set on them from a phone, or from this window before it reloaded.
  const elsewhere = aiBusy ? undefined : conflicts.state?.resolving;

  const excludeCurrent = useMemo(
    () => (b: main.Branch) => b.name !== currentBranch || !!b.remote,
    [currentBranch],
  );

  const searchResults = useBranchSearch(projectPath, query, pickerOpen, excludeCurrent);

  const pickerRef = useOutsideClick<HTMLDivElement>(
    () => setPickerOpen(false),
    pickerOpen,
  );

  useEffect(() => {
    if (!open) {
      initRef.current = false;
      return;
    }
    if (initRef.current) return;
    initRef.current = true;

    setMode(mergeOpen ? "conflicts" : "picking");
    setPickerOpen(false);
    setQuery("");
    setBusy(false);
    setProgressLine("");
    setCommitCount(null);

    const otherBranches = branches.filter(
      (b) => b.name !== currentBranch || !!b.remote,
    );
    setSource(otherBranches[0] ?? null);

    let cancelled = false;
    const lastFetch = lastFetchAt.get(projectPath) ?? 0;
    if (Date.now() - lastFetch > FETCH_DEBOUNCE_MS) {
      setFetching(true);
      GitFetchAll(projectPath)
        .then(() => {
          if (cancelled) return;
          recordFetch(projectPath);
          onMerged();
          setFetchTick((t) => t + 1);
        })
        .catch(() => {})
        .finally(() => { if (!cancelled) setFetching(false); });
    }
    conflicts.reload().then((state) => {
      if (cancelled) return;
      if (needsResolving(state)) setMode("conflicts");
      else if (mergeOpen) setMode("picking");
    });
    GitDefaultBranch(projectPath)
      .then((name) => {
        if (cancelled || !name || name === currentBranch) return;
        const match =
          otherBranches.find((b) => b.name === name && !b.remote) ??
          otherBranches.find((b) => b.name === name);
        if (match) setSource(match);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // initRef short-circuits re-runs; branches is read once for the initial
    // source pick and shouldn't reset state when the parent refetches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectPath]);

  useEffect(() => {
    if (pickerOpen) setTimeout(() => searchRef.current?.focus(), 30);
  }, [pickerOpen]);

  useEffect(() => {
    if (!open || mode !== "picking" || !source) {
      setCommitCount(null);
      return;
    }
    let cancelled = false;
    GitCommitCount(projectPath, "HEAD", branchKey(source))
      .then((n) => { if (!cancelled) setCommitCount(n); })
      .catch(() => { if (!cancelled) setCommitCount(null); });
    return () => { cancelled = true; };
  }, [open, mode, source, projectPath, fetchTick]);

  const trial = useMergeTrial(projectPath, source && (commitCount ?? 0) > 0 ? branchKey(source) : null, fetchTick);

  useEffect(() => {
    if (!aiBusy) return;
    const cancel = EventsOn(MERGE_CONFLICT_PROGRESS_EVENT, (msg: string) => {
      setProgressLine(msg);
    });
    return () => {
      if (typeof cancel === "function") cancel();
    };
  }, [aiBusy]);

  const filtered = useMemo(() => {
    const base = !query
      ? branches.filter(excludeCurrent)
      : searchResults !== null
        ? searchResults
        : branches.filter((b) => excludeCurrent(b) && branchMatches(b, query));
    const rank = (b: main.Branch) => (b.remote ? 1 : 0);
    return [...base].sort((a, b) => rank(a) - rank(b));
  }, [branches, query, searchResults, excludeCurrent]);

  const merge = async () => {
    if (busy || !source) return;
    setBusy(true);
    try {
      await GitMerge(projectPath, branchKey(source));
      toast.success(
        commitCount === 0
          ? `${currentBranch} already has everything in ${source.name}`
          : `Merged ${source.name} into ${currentBranch}`,
      );
      onMerged();
      onClose();
    } catch (err) {
      const state = await conflicts.reload();
      onMerged();
      if (state.files.length > 0) {
        setMode("conflicts");
      } else {
        toast.error(`Merge failed: ${err}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const resolveWithAI = async () => {
    if (aiBusy || elsewhere || mode !== "conflicts") return;
    setProgressLine("");
    try {
      await gen.run((genId) =>
        ResolveMergeConflictsWithAI(
          projectName,
          projectPath,
          ai.selectedCLI,
          ai.selectedModel,
          ai.selectedEffort,
          aiEffectiveFast(ai.selectedCLI, ai.selectedModel, ai.selectedFast),
          genId,
        ),
      );
      const state = await conflicts.reload();
      onMerged();
      const left = remainingFiles(state).length;
      if (left > 0) {
        toast.warning(`${left} file${left === 1 ? "" : "s"} still ${left === 1 ? "has" : "have"} conflicts`);
      } else if (state.merging || state.rebasing) {
        toast.success(`Conflicts resolved — continue the ${state.rebasing ? "rebase" : "merge"} to finish it`);
      } else {
        toast.success("Conflicts resolved — review and commit");
        onClose();
      }
    } catch (err) {
      if (!isCanceledError(err)) toast.error(`AI resolve failed: ${err}`);
    } finally {
      setProgressLine("");
    }
  };

  // A stop leaves whatever the agent already staged in place; the remaining
  // conflicts are still listed when the dialog is reopened.
  const closeDialog = () => {
    gen.cancel();
    onClose();
  };

  const continueMerge = async () => {
    const { source: merged = "", rebasing = false, branch = "" } = conflicts.state ?? {};
    if (!(await conflicts.continueMerge())) return;
    onMerged();
    // A rebase puts its commits on one by one, and the next can stop it too.
    if (rebasing && needsResolving(await conflicts.reload())) {
      toast.info("The next commit has conflicts too");
      return;
    }
    if (onFinished) onFinished();
    else if (rebasing) toast.success(branch ? `Rebased ${branch}` : "Rebase finished");
    else toast.success(merged ? `Merged ${merged} into ${currentBranch}` : "Merge committed");
    onClose();
  };

  const abort = async () => {
    if (aiBusy || elsewhere) return;
    try {
      await GitAbortMerge(projectPath);
      toast.success(conflicts.state?.rebasing ? "Rebase aborted" : "Merge aborted");
      onMerged();
      onClose();
    } catch (err) {
      toast.error(`Abort failed: ${err}`);
    }
  };

  const interactive = !busy && !aiBusy && !elsewhere;
  const canMerge = !!source && !busy && excludeCurrent(source) && commitCount !== 0;

  const commitCountLabel = (() => {
    if (!source) return "";
    if (commitCount === null) return "Checking…";
    if (commitCount === 0) return "Up to date — nothing to merge";
    return `${commitCount} commit${commitCount === 1 ? "" : "s"} will be merged`;
  })();

  return (
    <Modal
      open={open}
      onClose={closeDialog}
      backdrop={false}
      draggable
      closeOnEscape={!busy}
      zIndexClassName="z-[60]"
      contentClassName={`${mode === "conflicts" ? "w-[580px]" : "w-[480px]"} overflow-visible rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl`}
    >
      <div
        data-modal-drag-handle
        className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3"
      >
        <h3 className="min-w-0 truncate text-sm font-semibold text-[var(--text-primary)]">
          {mode === "conflicts" && conflicts.state
            ? mergeTitle(conflicts.state, currentBranch)
            : "Merge"}
        </h3>
        <button
          onClick={closeDialog}
          disabled={busy}
          aria-label="Close"
          className="rounded-md p-0.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
        >
          <XIcon />
        </button>
      </div>

      {mode === "picking" ? (
        <>
          <div
            className="px-4 py-4"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !pickerOpen && canMerge) {
                e.preventDefault();
                merge();
              }
            }}
          >
            <div className="flex items-center gap-2.5">
              <div ref={pickerRef} className="relative min-w-0 flex-1">
                <button
                  onClick={() => setPickerOpen((v) => !v)}
                  disabled={busy}
                  className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2 text-left text-[13px] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
                >
                  {source?.remote ? <CloudBranchIcon size={14} /> : <BranchIcon size={14} />}
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="truncate font-mono">
                      {source ? source.name : "No branches"}
                    </span>
                    {source?.remote && <RemoteBadge remote={source.remote} />}
                  </span>
                  <span className="text-[var(--text-muted)]"><ChevronDownIcon /></span>
                </button>
                {pickerOpen && (
                <div className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl">
                  <div className="border-b border-[var(--border)] p-2">
                    <input
                      ref={searchRef}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search branches"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      className="w-full rounded-md bg-transparent px-2 py-1.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  </div>
                  <div className="max-h-[280px] overflow-y-auto py-1">
                    {filtered.length === 0 && (
                      <div className="px-3 py-2 text-[12px] text-[var(--text-muted)]">
                        {query ? "No matches" : "No other branches"}
                      </div>
                    )}
                    {filtered.map((b) => {
                      const key = branchKey(b);
                      const age = relativeTime(b.committerDate);
                      const isSelected = source && branchKey(source) === key;
                      return (
                        <button
                          key={key}
                          onClick={() => {
                            setSource(b);
                            setPickerOpen(false);
                            setQuery("");
                          }}
                          className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[12.5px] transition-colors hover:bg-[var(--bg-hover)] ${
                            isSelected ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                          }`}
                        >
                          {b.remote ? <CloudBranchIcon size={13} /> : <BranchIcon size={13} />}
                          <span className="flex min-w-0 flex-1 items-center gap-1.5">
                            <span className="truncate font-mono">{b.name}</span>
                            {b.remote && <RemoteBadge remote={b.remote} />}
                          </span>
                          {age && <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{age}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              </div>
              <span className="text-[var(--text-muted)]">→</span>
              <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-[var(--text-secondary)]">
                <BranchIcon size={14} />
                <span className="truncate font-mono">{currentBranch || "current branch"}</span>
              </span>
            </div>
            <p className="mt-2 flex min-h-[16px] items-center gap-2 text-[11px] text-[var(--text-muted)]">
              <span>{commitCountLabel}</span>
              {fetching && (
                <span className="ml-auto inline-flex items-center gap-1 text-[var(--text-muted)]">
                  <span className="inline-block h-1 w-1 animate-pulse rounded-full bg-[var(--text-muted)]" />
                  Fetching latest…
                </span>
              )}
            </p>
            {trial && <MergeTrialLine trial={trial} />}
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-4 py-3">
            <button
              onClick={closeDialog}
              disabled={busy}
              className="rounded-lg px-3.5 py-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              onClick={merge}
              disabled={!canMerge}
              className="rounded-lg bg-[var(--text-primary)] px-4 py-1.5 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90 disabled:opacity-30"
            >
              {busy ? "Merging…" : "Merge"}
            </button>
          </div>
        </>
      ) : (
        <MergeConflictsPanel
          projectPath={projectPath}
          target={currentBranch}
          conflicts={conflicts}
          interactive={interactive}
          aiBusy={aiBusy || !!elsewhere}
          progressLine={elsewhere?.line ?? progressLine}
          ai={ai}
          onResolveWithAI={resolveWithAI}
          onCancelAI={elsewhere ? conflicts.stopAI : gen.cancel}
          onAbort={abort}
          onContinue={continueMerge}
          onDone={onClose}
        />
      )}
    </Modal>
  );
}
