import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { copyToClipboard } from "../copyToClipboard";
import { toast } from "../notifications/toast";
import {
  CheckoutBranch,
  CreateBranch,
  DeleteBranch,
  DeleteRemoteTrackingRef,
  GitFetchAll,
  GitPruneRemotes,
  GitPush,
  PullBranch,
  RenameBranch,
} from "../../bridge/commands";
import { useAppStore } from "../store/app";
import { getSettings } from "../store/settings";
import type { PullRequestInfo } from "../types";
import { useAIPicker } from "../hooks/useAIPicker";
import { useFooterAutoCommit } from "../hooks/useFooterAutoCommit";
import {
  DEFAULT_PULL_CONFIG,
  DEFAULT_PUSH_CONFIG,
  DEFAULT_FETCH_CONFIG,
  pullFlags,
  pushFlags,
  fetchFlags,
  type GitPullConfig,
  type GitPushConfig,
  type GitFetchConfig,
} from "../gitOptions";
import { main } from "../../bridge/models";
import { BrowserOpenURL } from "../../bridge/runtime";
import { useAnchoredPanel } from "../hooks/useAnchoredPanel";
import { useEventListener } from "../hooks/useEventListener";
import { useFooterCompact } from "../hooks/useFooterCompact";
import type { useGitStatus } from "../hooks/useGitStatus";
import { CreateBranchModal } from "./CreateBranchModal";
import { DiscardAllDialog } from "./DiscardAllDialog";
import { SyncButton } from "./SyncButton";
import { CommitModal } from "./CommitModal";
import { LineCounts } from "./LineCounts";
import { AutoPRModal } from "./AutoPRModal";
import { isMergeOpen } from "../mergeOpen";
import { MergeBranchDialog } from "./MergeBranchDialog";
import { MergeOpenButton } from "./MergeOpenButton";
import { CopyMergeDialogs } from "./CopyMergeDialogs";
import { CopyMergeRow } from "./CopyMergeRow";
import { useCopyMerge } from "../hooks/useCopyMerge";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { DeleteBranchDialog } from "./DeleteBranchDialog";
import { SwitchBusyDialog } from "./SwitchBusyDialog";
import { useSwitchGuard } from "../hooks/useSwitchGuard";
import { ChevronDownIcon, UploadIcon } from "./icons";
import { CommitHistoryModal } from "./history/CommitHistoryModal";
import { BranchButton } from "./BranchButton";
import { useRecentCommits } from "../hooks/useRecentCommits";
import { useOverlay } from "../store/overlay";
import { BranchSearchMenu } from "./BranchSearchMenu";
import { CommitActionsMenu } from "./CommitActionsMenu";
import { isUnpublished } from "./branchUtils";
import { shouldFetch, recordFetch } from "../gitFetchThrottle";
import { toastPullError } from "../gitPullErrors";
import { toastPushError } from "../gitPushErrors";
import { canAmendCommit, canUndoCommit } from "../commitRewrite";
import { undoCommit } from "../commitUndo";
import { pulledText, pushedText, syncedText } from "../gitToastText";
import { announcePush } from "../pushNextSteps";
import { syncAction, type SyncKind } from "../syncAction";

const BRANCH_MENU_WIDTH = 520;
const COMMIT_MENU_WIDTH = 320;

export function BranchSwitcher({
  projectName,
  projectPath,
  gitState,
  pullRequest = null,
  active = true,
  onCreatePr,
}: {
  projectName: string;
  projectPath: string;
  gitState: ReturnType<typeof useGitStatus>;
  pullRequest?: PullRequestInfo | null;
  active?: boolean;
  onCreatePr: () => void;
}) {
  const openPr = pullRequest?.state === "OPEN" ? pullRequest : null;
  const { status, branches, diffStat, refresh } = gitState;
  const recentCommits = useRecentCommits(projectPath, active);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createPrefill, setCreatePrefill] = useState("");
  const [committing, setCommitting] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergingBack, setMergingBack] = useState(false);
  const [showingHistory, setShowingHistory] = useState(false);
  const [historyFrom, setHistoryFrom] = useState<string | null>(null);
  const [commitMenuOpen, setCommitMenuOpen] = useState(false);
  const [confirmDiscardAllOpen, setConfirmDiscardAllOpen] = useState(false);
  const [deletingBranch, setDeletingBranch] = useState<main.Branch | null>(
    null,
  );
  const [removingRemote, setRemovingRemote] = useState<main.Branch | null>(
    null,
  );
  const [pruning, setPruning] = useState(false);
  const pruningRef = useRef(false);
  const ai = useAIPicker(commitMenuOpen, projectName);
  const mergeBack = useCopyMerge(projectName, commitMenuOpen);
  const switching = useSwitchGuard(projectName);
  const auto = useFooterAutoCommit({ projectName, projectPath, active, ai, setBusy, refresh });

  const branchMenu = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open,
    onClose: () => setOpen(false),
    width: BRANCH_MENU_WIDTH,
    side: "above",
  });
  const commitMenu = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open: commitMenuOpen,
    onClose: () => setCommitMenuOpen(false),
    width: COMMIT_MENU_WIDTH,
    side: "above",
  });
  useOverlay(open || commitMenuOpen);
  const compact = useFooterCompact();

  // On <body>, the menus would outlive a pane hidden by switching project.
  useEffect(() => {
    if (active) return;
    setOpen(false);
    setCommitMenuOpen(false);
  }, [active]);

  useEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") setOpen(false);
    },
    document,
    open && !creating,
  );

  if (!status?.isGitRepo) return null;

  const checkout = (branch: main.Branch) => {
    if (busy || branch.name === status.branch) {
      setOpen(false);
      return;
    }
    switching.guard(branch.name, () => void switchTo(branch));
  };

  const switchTo = async (branch: main.Branch) => {
    setBusy(true);
    try {
      await CheckoutBranch(projectPath, branch.name, branch.remote ?? "");
      await refresh();
      setOpen(false);
    } catch (err) {
      toast.error(`Couldn't switch to ${branch.name}: ${err}`);
    } finally {
      setBusy(false);
    }
  };

  const create = (name: string, from?: string, issue?: number) => {
    if (!name || busy) return;
    const run = () => void createBranch(name, from, issue);
    if (from && from !== status.branch) switching.guard(name, run);
    else run();
  };

  const createBranch = async (name: string, from?: string, issue?: number) => {
    setBusy(true);
    try {
      await CreateBranch(projectPath, name, from, issue);
      await refresh();
      setOpen(false);
      setCreating(false);
    } catch (err) {
      toast.error(`Couldn't create ${name}: ${err}`);
    } finally {
      setBusy(false);
    }
  };

  // Deleted-on-remote branches leave stale remote-tracking refs that a plain
  // fetch never removes, so they linger in the list (as cloud entries) until a
  // prune. Kick off a throttled, non-blocking `fetch --prune` when the picker
  // opens; the list re-renders from local refs immediately and updates when the
  // prune lands. Offline/no-remote just no-ops via the swallowed error.
  const maybePrune = () => {
    if (pruningRef.current || !shouldFetch(projectPath)) return;
    pruningRef.current = true;
    recordFetch(projectPath);
    setPruning(true);
    GitPruneRemotes(projectPath)
      .then(() => refresh())
      .catch(() => {})
      .finally(() => {
        pruningRef.current = false;
        setPruning(false);
      });
  };

  const toggleOpen = () => {
    if (!open) {
      refresh();
      maybePrune();
    }
    setOpen(!open);
  };

  const runPull = async (cfg: GitPullConfig) => {
    if (busy) return;
    setCommitMenuOpen(false);
    setBusy(true);
    const { behind, branch } = status;
    try {
      await PullBranch(projectPath, cfg.strategy, pullFlags(cfg));
      await refresh();
      toast.success(pulledText(behind, branch));
    } catch (err) {
      toastPullError(err, {
        label: "Couldn't pull",
        projectPath,
        resolve: () => setMerging(true),
        retry: () => void runPull(cfg),
        retryWithAutostash: () => void runPull({ ...cfg, autostash: true }),
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const runPullDefault = () =>
    runPull(getSettings().gitPull ?? DEFAULT_PULL_CONFIG);

  const runPush = async (cfg: GitPushConfig) => {
    if (busy) return;
    setCommitMenuOpen(false);
    setBusy(true);
    const { ahead, branch } = status;
    try {
      await GitPush(projectPath, pushFlags(cfg));
      await refresh();
      void announcePush(pushedText(ahead, branch), projectPath);
    } catch (err) {
      toastPushError(err, `Couldn't push: ${err}`, {
        retry: () => void runPush(cfg),
        pullAndPush: () => void runSync(),
      });
    } finally {
      setBusy(false);
    }
  };

  const runPushDefault = () =>
    runPush(getSettings().gitPush ?? DEFAULT_PUSH_CONFIG);

  const runFetch = async (cfg: GitFetchConfig) => {
    if (busy) return;
    setCommitMenuOpen(false);
    setBusy(true);
    try {
      await GitFetchAll(projectPath, fetchFlags(cfg));
      await refresh();
      toast.success("Fetched");
    } catch (err) {
      toast.error(`Couldn't fetch: ${err}`, { retry: () => void runFetch(cfg) });
    } finally {
      setBusy(false);
    }
  };

  const runFetchDefault = () =>
    runFetch(getSettings().gitFetch ?? DEFAULT_FETCH_CONFIG);

  const runSync = async (autostash = false) => {
    if (busy) return;
    setBusy(true);
    const configured = getSettings().gitPull ?? DEFAULT_PULL_CONFIG;
    const pull = autostash ? { ...configured, autostash } : configured;
    const push = getSettings().gitPush ?? DEFAULT_PUSH_CONFIG;
    const { behind, ahead, branch } = status;
    let pulled = false;
    try {
      await PullBranch(projectPath, pull.strategy, pullFlags(pull));
      pulled = true;
      await GitPush(projectPath, pushFlags(push));
      await refresh();
      void announcePush(syncedText(behind, ahead, branch), projectPath);
    } catch (err) {
      const retry = () => void runSync(autostash);
      if (pulled) {
        toastPushError(err, `Pulled, but couldn't push: ${err}`, { retry, pullAndPush: retry });
      } else {
        toastPullError(err, {
          label: "Couldn't sync",
          projectPath,
          resolve: () => setMerging(true),
          retry,
          retryWithAutostash: () => void runSync(true),
        });
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const runSyncAction = (kind: SyncKind) =>
    kind === "sync" ? runSync() : kind === "pull" ? runPullDefault() : runPushDefault();

  const renameBranch = async (b: main.Branch, newName: string) => {
    setBusy(true);
    try {
      await RenameBranch(projectPath, b.name, newName);
      await refresh();
      return true;
    } catch (err) {
      toast.error(`Couldn't rename ${b.name}: ${err}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    const b = deletingBranch;
    if (!b) return;
    setBusy(true);
    try {
      await DeleteBranch(projectPath, b.name);
      await refresh();
      setDeletingBranch(null);
    } catch (err) {
      toast.error(`Couldn't delete ${b.name}: ${err}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveRemote = async () => {
    const b = removingRemote;
    if (!b || !b.remote) return;
    setBusy(true);
    try {
      await DeleteRemoteTrackingRef(projectPath, b.remote, b.name);
      await refresh();
      setRemovingRemote(null);
    } catch (err) {
      toast.error(`Couldn't remove ${b.remote}/${b.name}: ${err}`);
    } finally {
      setBusy(false);
    }
  };

  const sync = status.hasUpstream ? syncAction(status.ahead, status.behind) : null;
  // A merged pull request's branch is usually deleted on the remote for good.
  const unpublished = isUnpublished(status) && pullRequest?.state !== "MERGED";

  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {unpublished && (
        <button
          onClick={runPushDefault}
          disabled={busy}
          title={busy ? "Pushing…" : "Push this branch to the remote for the first time"}
          className="flex items-center gap-1 whitespace-nowrap rounded-md border border-[var(--composer-border)] bg-[var(--composer-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--composer-fg-secondary)] transition-all duration-100 hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)] active:scale-[0.97] disabled:opacity-40"
        >
          {busy ? <LoaderCircle size={12} className="animate-spin" /> : <UploadIcon size={12} />}
          Publish
        </button>
      )}
      {sync && <SyncButton action={sync} busy={busy} onClick={() => void runSyncAction(sync.kind)} />}
      <MergeOpenButton status={status} onClick={() => setMerging(true)} />
      <div ref={branchMenu.triggerRef}>
        <BranchButton
          branch={status.branch}
          open={open}
          busy={busy}
          onToggle={toggleOpen}
          commits={recentCommits}
          hideCard={showingHistory}
          onOpenCommit={(commit) => {
            setHistoryFrom(commit.hash);
            setShowingHistory(true);
          }}
          onViewHistory={() => {
            setHistoryFrom(null);
            setShowingHistory(true);
          }}
          onUndoCommit={
            canUndoCommit(recentCommits[0], status)
              ? (commit) => void undoCommit(projectPath, commit, () => void refresh())
              : undefined
          }
        />

        {open &&
          branchMenu.style &&
          createPortal(
            <div ref={branchMenu.panelRef} style={branchMenu.style} className="z-50">
              <BranchSearchMenu
                  projectPath={projectPath}
                  branches={branches}
                  current={status.branch}
                  uncommitted={status.uncommitted}
                  busy={busy}
                  pruning={pruning}
                  busyAgents={switching.agents}
                  onCheckout={checkout}
                  onCreate={create}
                  onRename={renameBranch}
                  onDelete={setDeletingBranch}
                  onRemoveRemote={setRemovingRemote}
                  onCopyName={copyToClipboard}
                  onNewBranch={(prefill) => {
                    setCreatePrefill(prefill);
                    setOpen(false);
                    setCreating(true);
                  }}
              />
            </div>,
            document.body,
          )}
      </div>
      <div
        ref={commitMenu.triggerRef}
        className="flex rounded-md border border-[var(--composer-border)] bg-[var(--composer-surface)]"
      >
        <button
          onClick={() => setCommitting(true)}
          disabled={busy || status.uncommitted === 0}
          title={
            status.uncommitted > 0 ? "Commit changes" : "No changes to commit"
          }
          aria-label={compact ? "Commit" : undefined}
          className="flex items-center gap-1 rounded-l-md px-2.5 py-1 text-[11px] font-medium text-[var(--composer-fg-secondary)] transition-all duration-100 hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <CommitIcon />
          {!compact && <span>Commit</span>}
          {status.uncommitted > 0 &&
            (diffStat && diffStat.linesAdded + diffStat.linesRemoved > 0 ? (
              <LineCounts
                added={diffStat.linesAdded}
                removed={diffStat.linesRemoved}
                className="ml-0.5"
              />
            ) : (
              <span className="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent-blue)]" />
            ))}
        </button>
        <button
          onClick={() => setCommitMenuOpen(!commitMenuOpen)}
          disabled={busy}
          className={`flex items-center rounded-r-md border-l border-[var(--composer-border)] px-1.5 py-1 transition-all duration-100 hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)] active:scale-[0.97] disabled:opacity-40 ${
            commitMenuOpen
              ? "bg-[var(--composer-hover-bg)] text-[var(--composer-fg)]"
              : "text-[var(--composer-fg-secondary)]"
          }`}
        >
          <ChevronDownIcon />
        </button>
        {commitMenuOpen &&
          commitMenu.style &&
          createPortal(
            <div ref={commitMenu.panelRef} style={commitMenu.style} className="z-50">
              <CommitActionsMenu
                projectPath={projectPath}
                busy={busy}
                uncommitted={status.uncommitted}
                openPr={openPr}
                showAI={ai.anyAvailable}
                onReview={() => {
                  setCommitMenuOpen(false);
                  useAppStore.getState().openProjectDetailView(projectName, "changes");
                }}
                onPull={runPullDefault}
                onPush={runPushDefault}
                onFetch={runFetchDefault}
                onPullRequest={() => {
                  setCommitMenuOpen(false);
                  if (openPr) BrowserOpenURL(openPr.url);
                  else onCreatePr();
                }}
                onMerge={() => {
                  setCommitMenuOpen(false);
                  setMerging(true);
                }}
                mergeBack={
                  mergeBack && (
                    <CopyMergeRow
                      target={mergeBack}
                      busy={busy}
                      onClick={() => {
                        setCommitMenuOpen(false);
                        setMergingBack(true);
                      }}
                    />
                  )
                }
                onHistory={() => {
                  setCommitMenuOpen(false);
                  setHistoryFrom(null);
                  setShowingHistory(true);
                }}
                onAutoCommit={(andPush) => {
                  setCommitMenuOpen(false);
                  void auto.commit(andPush);
                }}
                onAutoPR={() => {
                  setCommitMenuOpen(false);
                  void auto.createPr();
                }}
                onDiscardAll={() => {
                  setCommitMenuOpen(false);
                  setConfirmDiscardAllOpen(true);
                }}
                onClose={() => setCommitMenuOpen(false)}
              />
            </div>,
            document.body,
          )}
      </div>
      <CreateBranchModal
        open={creating}
        busy={busy}
        projectName={projectName}
        projectPath={projectPath}
        status={status}
        branches={branches}
        initialName={createPrefill}
        onClose={() => setCreating(false)}
        onCreate={create}
        onSwitch={(branch) => {
          setCreating(false);
          checkout(branch);
        }}
      />
      <CommitModal
        open={committing || auto.reviewing}
        checkSecrets={auto.reviewing}
        projectName={projectName}
        projectPath={projectPath}
        onClose={() => {
          setCommitting(false);
          auto.endReview();
        }}
        onCommitted={refresh}
        lastCommit={canAmendCommit(recentCommits[0], status) ? recentCommits[0] : null}
      />
      <AutoPRModal
        open={auto.pr !== null}
        projectName={projectName}
        projectPath={projectPath}
        ai={auto.pr}
        onClose={auto.closePr}
        onChanged={refresh}
      />
      <CommitHistoryModal
        open={showingHistory}
        projectPath={projectPath}
        branch={status.branch}
        initialHash={historyFrom}
        onClose={() => setShowingHistory(false)}
      />
      <MergeBranchDialog
        open={merging}
        projectName={projectName}
        projectPath={projectPath}
        currentBranch={status.branch}
        branches={branches}
        mergeOpen={isMergeOpen(status)}
        onClose={() => setMerging(false)}
        onMerged={refresh}
      />
      {mergeBack && (
        <CopyMergeDialogs
          target={mergeBack}
          open={mergingBack}
          onClose={() => setMergingBack(false)}
          onChanged={refresh}
        />
      )}
      <DiscardAllDialog
        open={confirmDiscardAllOpen}
        projectName={projectName}
        projectPath={projectPath}
        onClose={() => setConfirmDiscardAllOpen(false)}
        onChanged={refresh}
      />
      <DeleteBranchDialog
        projectPath={projectPath}
        branch={deletingBranch?.name ?? null}
        busy={busy}
        onCancel={() => setDeletingBranch(null)}
        onConfirm={handleDelete}
      />
      <SwitchBusyDialog asked={switching.asked} onDismiss={switching.dismiss} />
      <ConfirmDialog
        open={removingRemote !== null}
        title="Remove branch from list"
        confirmLabel="Remove"
        disabled={busy}
        body={
          <>
            Remove{" "}
            <span className="font-medium text-[var(--text-primary)]">
              {removingRemote?.remote}/{removingRemote?.name}
            </span>
            ? This clears the copy lpm keeps locally — it doesn&apos;t change
            anything on the remote. If the branch still exists there, it will
            come back the next time you fetch.
          </>
        }
        onCancel={() => setRemovingRemote(null)}
        onConfirm={handleRemoveRemote}
      />
    </div>
  );
}

function CommitIcon({ size = 12 }: { size?: number } = {}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="3" />
      <line x1="3" y1="12" x2="9" y2="12" />
      <line x1="15" y1="12" x2="21" y2="12" />
    </svg>
  );
}
