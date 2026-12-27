package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.model.AILimitReply
import cx.lpm.mobile.core.model.AIRetried
import cx.lpm.mobile.core.model.CommitHookFailure
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.GitBranchPull
import cx.lpm.mobile.core.model.GitConflictOp
import cx.lpm.mobile.core.model.GitConflictSide
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.model.GitSnapshot
import java.util.UUID

/**
 * A finished Git op's short confirmation ("Pulled", "Pushed", "Fetched"). Every
 * notice is distinct, so the same op finishing twice in a row shows again. A discard
 * the Mac kept a copy of carries that copy's id in [undo], and the notice offers Undo; a
 * push's offers what usually comes [next]. A [busy] one says what is going on, and stays
 * until that is over.
 */
data class GitNotice(
    val text: String,
    val undo: String? = null,
    val next: GitNextStep? = null,
    val busy: Boolean = false,
    /** What to know about it, on lines of its own. */
    val detail: String? = null,
    val id: String = UUID.randomUUID().toString()
) {
    val hasButton: Boolean get() = undo != null || next != null

    /**
     * Long enough to read it, or to reach its button, which stays as long as the desktop's
     * undo toast.
     */
    val shownMs: Long
        get() = when {
            hasButton -> 10_000
            detail != null -> 6_000
            text.length > LONG_TEXT -> 4_000
            else -> 2_000
        }

    private companion object {
        const val LONG_TEXT = 32
    }
}

/** A pull request title and body the Mac drafted. */
data class GitPrDraft(val title: String, val body: String)

/** One changed file of one project, the key of its diff. */
data class GitDiffKey(val project: String, val path: String)

/**
 * Each project's repository snapshot, its files' diffs, and the Git operations in
 * flight. A failed op lands in [opError]; the pull request sheet's own failures in
 * [prError], the branch sheet's in [branchError], so an open sheet's error doesn't
 * also fire the screen's alert. [generatedMessage], [prDraft] and [createdPrUrl] are
 * replies the screen takes once (`consume…`); [commitTick] and [checkoutTick] count
 * successes the screens react to.
 */
data class GitState(
    val snapshots: Map<String, GitSnapshot> = emptyMap(),
    val loadError: Map<String, String> = emptyMap(),
    val loading: Set<String> = emptySet(),
    /** Projects whose last load got no snapshot: the one held, if any, is from before it. */
    val loadFailed: Set<String> = emptySet(),
    val pulling: Set<String> = emptySet(),
    val pushing: Set<String> = emptySet(),
    val fetching: Set<String> = emptySet(),
    val discarding: Set<String> = emptySet(),
    val restoringDiscard: Set<String> = emptySet(),
    /** The merge-conflicts panel: what was asked of the Mac. */
    val conflictOps: Map<String, GitConflictOp> = emptyMap(),
    /** What the AI working through a project's conflicts is doing. */
    val resolvingConflicts: Map<String, String> = emptyMap(),
    /** The side each conflicted file was resolved with from here. */
    val conflictSides: Map<String, Map<String, GitConflictSide>> = emptyMap(),
    val undoingAutoPull: Set<String> = emptySet(),
    val committing: Set<String> = emptySet(),
    /**
     * Commits that push once they land (the commit sheet's Commit and Push), kept until
     * that push finishes: [commitTick] counts the commit then.
     */
    val commitPushing: Set<String> = emptySet(),
    /**
     * The hook that stopped a project's last commit, for the commit sheet's panel in
     * place of [opError], and that commit as it was asked for.
     */
    val hookFailures: Map<String, CommitHookFailure> = emptyMap(),
    val stoppedCommits: Map<String, PendingCommit> = emptyMap(),
    /** Counts the commits that didn't go through, whose picked files are then read again. */
    val commitStops: Map<String, Int> = emptyMap(),
    val generatingMessage: Set<String> = emptySet(),
    val generatingPr: Set<String> = emptySet(),
    val creatingPr: Set<String> = emptySet(),
    /** A failed op, presented by whichever of the project's screens is showing. */
    val opError: Map<String, GitOpError> = emptyMap(),
    val prError: Map<String, String> = emptyMap(),
    /**
     * The Claude limit a project's last commit message or PR draft stopped at, for its
     * sheet to offer another account; and who wrote the last one after a stop.
     */
    val genLimit: Map<String, AILimitReply> = emptyMap(),
    val genRetried: Map<String, AIRetried> = emptyMap(),
    val prLimit: Map<String, AILimitReply> = emptyMap(),
    val prRetried: Map<String, AIRetried> = emptyMap(),
    val notice: Map<String, GitNotice> = emptyMap(),
    val generatedMessage: Map<String, String> = emptyMap(),
    val commitTick: Map<String, Int> = emptyMap(),
    /** Counts the times a project's files were said to have changed, or may have. */
    val changeTick: Map<String, Int> = emptyMap(),
    val prDraft: Map<String, GitPrDraft> = emptyMap(),
    val createdPrUrl: Map<String, String> = emptyMap(),
    val diffs: Map<GitDiffKey, GitDiffResult> = emptyMap(),
    val diffLoading: Set<GitDiffKey> = emptySet(),
    val diffError: Map<GitDiffKey, String> = emptyMap(),
    /** Files marked "viewed" on the review screen, by project; kept across refreshes. */
    val viewed: Map<String, Set<String>> = emptyMap(),
    val branches: Map<String, List<GitBranch>> = emptyMap(),
    val currentBranch: Map<String, String> = emptyMap(),
    val branchesLoading: Set<String> = emptySet(),
    val branchError: Map<String, String> = emptyMap(),
    /** Each project's pull requests by the branch they were made from. */
    val branchPulls: Map<String, Map<String, GitBranchPull>> = emptyMap(),
    /** The branch each project is switching to. */
    val checkingOut: Map<String, String> = emptyMap(),
    val checkoutTick: Map<String, Int> = emptyMap(),
    val creatingBranch: Set<String> = emptySet()
) {
    /** The Review Changes count; null until a snapshot loads or when it isn't a repo. */
    fun changedCount(project: String): Int? = snapshots[project]?.takeIf { it.isRepo }?.files?.size

    fun isViewed(project: String, path: String): Boolean = viewed[project]?.contains(path) == true
}
