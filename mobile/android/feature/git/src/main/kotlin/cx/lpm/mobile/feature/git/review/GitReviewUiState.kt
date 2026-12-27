package cx.lpm.mobile.feature.git.review

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.git.GitNotice
import cx.lpm.mobile.core.data.git.GitOpError
import cx.lpm.mobile.core.model.AILimitReply
import cx.lpm.mobile.core.model.AIRetried
import cx.lpm.mobile.core.model.CommitHookFailure
import cx.lpm.mobile.core.model.CommitPick
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.model.PictureReview
import cx.lpm.mobile.core.model.SecretFinding
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.feature.git.data.CommitDraft

/** What the review screen shows instead of its list. */
enum class ReviewOverlay {
    Skeleton,
    Unreachable,
    NotRepo,
    NoChanges,
    TurnUnreachable,
    TurnNothing,
    BranchUnreachable,
    BranchNothing,
    BranchNoCommits,
    BranchAllPushed
}

/**
 * What Changes reviews: the uncommitted work, what the last turn an agent took changed, or
 * what the branch's own commits changed.
 */
enum class ReviewScope { Uncommitted, LastTurn, Branch }

/**
 * Which commit-sheet button is running: Commit and Push's look for secrets, commit or
 * push, or Commit only's look or commit.
 */
enum class CommitBusy { Checking, Committing, Pushing, CheckingOnly, CommittingOnly }

/** The branch's open pull request, which the Branch scope opens instead of creating one. */
@Immutable
data class OpenPullRequest(val number: Int, val url: String)

/**
 * The review screen (iOS `GitReviewView`): its rows, the title's +A −D across every
 * parsed file, the commit sheet's message and files, and the project's terminals for
 * "Ask agent…".
 */
@Immutable
data class GitReviewUiState(
    val project: String = "",
    val overlay: ReviewOverlay? = ReviewOverlay.Skeleton,
    val loadError: String? = null,
    val ghCli: Boolean = false,
    val rows: List<ReviewRow> = emptyList(),
    /** Long diff lines wrap to the screen ("Wrap", one choice for every file). */
    val wrap: Boolean = true,
    /** Lines that only moved sideways show as unchanged ("Hide Whitespace"). */
    val hidesWhitespace: Boolean = false,
    val commitFiles: List<CommitFile> = emptyList(),
    /** Files that still have merge conflicts, for the desktop's ConflictNotice. */
    val conflicted: List<String> = emptyList(),
    /** Files that changed under their ticks, which may not be where they were. */
    val moved: List<String> = emptyList(),
    val added: Int = 0,
    val removed: Int = 0,
    val message: String = "",
    /** The message is the one the Mac drafted from the diff. */
    val drafted: Boolean = false,
    /** That one took the place of a typed message, which can be put back. */
    val replacedTyped: Boolean = false,
    val selectedCount: Int = 0,
    /** The project as the projects list names it. */
    val projectLabel: String = "",
    /** The checked-out branch, which Commit and Push sends to origin; null when detached. */
    val branch: String? = null,
    val generating: Boolean = false,
    /** The Claude limit the last message stopped at, for the strip under it. */
    val aiLimit: AILimitReply? = null,
    /** Who wrote the message after a limit ("Written on Personal"). */
    val aiRetried: AIRetried? = null,
    val busy: CommitBusy? = null,
    val canCommit: Boolean = false,
    /** Bumped by each commit that lands (after its push, if it pushes), which closes the commit sheet. */
    val commitTick: Int = 0,
    val opError: GitOpError? = null,
    /** The git hook that stopped the last commit, which the commit sheet's panel shows. */
    val hook: CommitHookFailure? = null,
    val notice: GitNotice? = null,
    /** The Mac discards one file's changes: each file's "…" offers "Discard Changes…". */
    val canDiscardFiles: Boolean = false,
    /** A discard is running for the project, so another waits. */
    val discarding: Boolean = false,
    val terminals: List<TerminalInfo> = emptyList(),
    /** The commit being written, shown over Commit while it has a message or a file left out. */
    val draft: DraftChip? = null,
    /** The comments waiting to go to an agent, over Commit; null while there are none. */
    val comments: CommentsBar? = null,
    /** No comment was ever left here, so the top of the list says how. */
    val commentHint: Boolean = false,
    /** The file the screen opened on, to scroll to once it's in the list; null once shown. */
    val focus: String? = null,
    /** What the Mac can review: the scope switch shows with more than one. */
    val scopes: List<ReviewScope> = emptyList(),
    val scope: ReviewScope = ReviewScope.Uncommitted,
    /** The two copies the last turn is between, for its pictures. */
    val turn: PictureReview.Turn? = null,
    val turnFiles: Int? = null,
    val branchFiles: Int? = null,
    val branchBase: String = "",
    val openPr: OpenPullRequest? = null,
    /** What the look for secrets found, holding the commit; empty while nothing is. */
    val findings: List<SecretFinding> = emptyList(),
    val flaggedFiles: Int = 0,
    val cleanFiles: Int = 0,
    val pendingPushes: Boolean = false
) {
    val committing: Boolean
        get() = busy == CommitBusy.Committing || busy == CommitBusy.CommittingOnly

    /** The other scopes that hold files, and how many, once known. */
    val otherScopes: List<Pair<ReviewScope, Int>>
        get() = listOf(ReviewScope.LastTurn to turnFiles, ReviewScope.Branch to branchFiles)
            .mapNotNull { (scope, files) -> files?.takeIf { it > 0 }?.let { scope to it } }
}

/**
 * A file in the commit sheet: in the commit or not, the +N −M that goes in once parsed,
 * the changes ticked in it, and whether it [opens] into them.
 */
@Immutable
data class CommitFile(
    val file: GitFile,
    val selected: Boolean,
    val added: Int?,
    val removed: Int?,
    val pick: CommitPick? = null,
    val opens: Boolean = false
) {
    /** All of it goes in. */
    val whole: Boolean get() = selected && pick?.leavesSome != true
}

/**
 * A kept commit draft: its message's first line, and the names of the files left out and
 * of those in it in part.
 */
@Immutable
data class DraftChip(
    val firstLine: String?,
    val leftOut: List<String>,
    val inPart: List<String> = emptyList()
)

/** The chip for [draft] over the changed [files]; null while there's nothing to keep. */
internal fun draftChip(draft: CommitDraft, files: List<GitFile>): DraftChip? {
    if (draft.isEmpty) return null
    val firstLine = draft.message.split(*NEWLINES).firstOrNull { it.isNotEmpty() }
    return DraftChip(
        firstLine = firstLine?.takeIf { it.isNotBlank() },
        leftOut = files.filter { it.path in draft.deselected }.map { it.name },
        inPart = files.filter { draft.inPart(it.path) }.map { it.name }
    )
}

// Swift's `Character.isNewline`.
private val NEWLINES = charArrayOf('\n', '\r', '\u000B', '\u000C', '\u0085', '\u2028', '\u2029')

/** One "Ask agent…": the file and the diff to attach. */
@Immutable
data class AskContext(val path: String, val diffText: String)
