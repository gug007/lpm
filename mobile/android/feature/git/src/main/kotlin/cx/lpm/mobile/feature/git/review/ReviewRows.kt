package cx.lpm.mobile.feature.git.review

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.model.CommitPick
import cx.lpm.mobile.core.model.GitConflictOp
import cx.lpm.mobile.core.model.GitConflictSide
import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.model.GitMergeState
import cx.lpm.mobile.core.model.ReviewComment
import cx.lpm.mobile.core.ui.diff.DiffBlock
import cx.lpm.mobile.core.ui.diff.DiffBlockKind
import cx.lpm.mobile.core.ui.diff.DiffGap
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.gapBelow
import cx.lpm.mobile.feature.git.data.GapStep
import java.time.Instant

/** A file Git left with merge conflicts. */
internal val GitFile.isConflicted: Boolean get() = status == "conflicted"

/** One row of the review list, keyed for the lazy list. */
@Immutable
sealed interface ReviewRow {
    val key: String

    /**
     * A merge, a pull or a rebase that stopped on conflicts, above everything else: what
     * was asked of the Mac ([op]), what the AI at it is doing ([resolving]) and the sides
     * picked from here.
     */
    data class MergeConflicts(
        val merge: GitMergeState,
        val branch: String = "",
        val op: GitConflictOp? = null,
        val resolving: String? = null,
        val sides: Map<String, GitConflictSide> = emptyMap(),
        /** The Mac can't be reached, so nothing here would get to it. */
        val away: Boolean = false
    ) : ReviewRow {
        override val key get() = "merge"

        val locked: Boolean get() = op != null || resolving != null || away

        /** The file [op] is about, when it's one. */
        val busyPath: String?
            get() = when (op) {
                is GitConflictOp.Take -> op.path
                is GitConflictOp.MarkResolved -> op.path
                else -> null
            }
    }

    /** "4 files changed" (or [title]) and "1 of 4 viewed" over the viewed progress bar. */
    data class Summary(val total: Int, val viewed: Int, val title: String? = null) : ReviewRow {
        override val key get() = "summary"
    }

    /**
     * A file's bar, pinned while its diff scrolls: collapse, status, name over folder
     * with +N −M once parsed, "Excluded" when left out of the commit, viewed, "…".
     * [changedSince] is when its diff changed after it was marked viewed.
     */
    data class FileHeader(
        val file: GitFile,
        val selected: Boolean,
        val collapsed: Boolean,
        val viewed: Boolean,
        val added: Int?,
        val removed: Int?,
        val changedSince: Instant? = null,
        /** False for a file already committed (the Branch scope): no Exclude. */
        val committable: Boolean = true,
        /** How many comments its lines have, waiting to go to an agent. */
        val comments: Int = 0,
        /** "1 of 2 changes", when only some of them go in the commit. */
        val inPart: String? = null
    ) : ReviewRow {
        val path: String get() = file.path
        override val key get() = "h:$path"
    }

    /** A block of [parsed], with the comments on its lines. */
    data class Block(
        val path: String,
        val block: DiffBlock,
        val parsed: ParsedDiff,
        val comments: List<ReviewComment> = emptyList()
    ) : ReviewRow {
        override val key get() = "b:$path:${block.id}"
    }

    /**
     * Unchanged lines left out of a file's diff, which a tap puts back: above [block], a
     * hunk's separator, or below the last change without one. [last] is the last line the
     * diff shows.
     */
    data class Gap(
        val path: String,
        val gap: DiffGap,
        val block: DiffBlock? = null,
        val step: GapStep? = null,
        val last: Int = 0
    ) : ReviewRow {
        override val key get() = if (block == null) "g:$path" else "b:$path:${block.id}"
    }

    /** A comment on a line the rows under it don't show, at the top of its file. */
    data class LooseComment(val comment: ReviewComment) : ReviewRow {
        override val key get() = "c:${comment.id}"
    }

    data class Note(val file: GitFile, val note: FileNote) : ReviewRow {
        val path: String get() = file.path
        override val key get() = "n:$path"
    }

    data class ShowAll(val path: String, val total: Int) : ReviewRow {
        override val key get() = "all:$path"
    }

    data object CreatePullRequest : ReviewRow {
        override val key get() = "pr"
    }
}

/** What a file shows instead of its diff. */
@Immutable
sealed interface FileNote {
    data object Binary : FileNote

    data object Empty : FileNote

    /** Hide Whitespace left nothing of its changes. */
    data object OnlyWhitespace : FileNote

    data object Loading : FileNote

    data class Failed(val message: String) : FileNote
}

/** One file of the review, with what's loaded for it. */
internal class ReviewFile(
    val file: GitFile,
    val result: GitDiffResult?,
    val error: String?,
    val parsed: ParsedDiff?,
    /** [parsed] as it's drawn: without its whitespace changes while those are hidden. */
    val shown: ParsedDiff? = parsed,
    val selected: Boolean,
    val viewed: Boolean,
    val collapsed: Boolean,
    val expanded: Boolean,
    val changedSince: Instant? = null,
    val comments: List<ReviewComment> = emptyList(),
    /** How many lines the file has, once its text is here for an opened gap. */
    val fileLines: Int? = null,
    val gapStep: GapStep? = null,
    /** The changes ticked in it, once it no longer goes in or stays out as a whole. */
    val pick: CommitPick? = null
)

/**
 * The review list (iOS `GitReviewView`'s `List`): the conflicts of a stopped [merge],
 * the summary, each file as a header bar and (unless collapsed) its diff, and "Create Pull Request" when the GitHub CLI
 * is there. No changes leaves it empty for the "No changes" overlay.
 */
internal fun reviewRows(
    files: List<ReviewFile>,
    ghCli: Boolean,
    merge: ReviewRow.MergeConflicts? = null
): List<ReviewRow> = buildList {
    merge?.let(::add)
    if (files.isEmpty()) return@buildList
    add(ReviewRow.Summary(files.size, files.count { it.viewed }))
    files.forEach { addFile(it) }
    if (ghCli) add(ReviewRow.CreatePullRequest)
}

/** The Last Turn and Branch scopes' list: its heading over the files, read only. */
internal fun readOnlyRows(files: List<ReviewFile>, heading: String): List<ReviewRow> = buildList {
    if (files.isEmpty()) return@buildList
    add(ReviewRow.Summary(files.size, files.count { it.viewed }, heading))
    files.forEach { addFile(it, committable = false) }
}

private fun MutableList<ReviewRow>.addFile(f: ReviewFile, committable: Boolean = true) {
    val path = f.file.path
    add(
        ReviewRow.FileHeader(
            file = f.file,
            selected = f.selected,
            collapsed = f.collapsed,
            viewed = f.viewed,
            added = f.parsed?.addedCount,
            removed = f.parsed?.removedCount,
            changedSince = f.changedSince,
            committable = committable,
            comments = f.comments.size,
            inPart = f.pick?.leftText
        )
    )
    if (f.collapsed) return
    val result = f.result
    val note = when {
        result == null -> f.error?.let(FileNote::Failed) ?: FileNote.Loading
        result.binary -> FileNote.Binary
        result.diff.isBlank() -> FileNote.Empty
        f.parsed == null -> FileNote.Loading
        f.shown?.blocks.isNullOrEmpty() && f.shown != f.parsed -> FileNote.OnlyWhitespace
        else -> null
    }
    if (note != null) {
        add(ReviewRow.Note(f.file, note))
        return
    }
    val parsed = f.shown ?: return
    val blocks = shownBlocks(parsed, f.expanded)
    val placed = blocks.map { block ->
        if (f.comments.isEmpty()) {
            emptyList()
        } else {
            block.lines.flatMap { f.comments.on(parsed.lines[it.id]) }
        }
    }
    val shown = placed.flatten().mapTo(mutableSetOf()) { it.id }
    f.comments.filterNot { it.id in shown }.forEach { add(ReviewRow.LooseComment(it)) }
    fun gapRow(gap: DiffGap, block: DiffBlock? = null) =
        ReviewRow.Gap(path, gap, block, f.gapStep?.takeIf { it.gap == gap }, parsed.lastLine)
    blocks.zip(placed) { block, comments ->
        add(block.gap?.let { gapRow(it, block) } ?: ReviewRow.Block(path, block, parsed, comments))
    }
    if (blocks.size < parsed.blocks.size) {
        add(ReviewRow.ShowAll(path, parsed.lines.size))
    } else if (result?.truncated == false) {
        parsed.gapBelow(f.fileLines)?.let { add(gapRow(it)) }
    }
}

private val ParsedDiff.lastLine: Int get() = lines.lastOrNull()?.newNumber ?: 0

/**
 * Whole blocks up to the soft line cap unless expanded, so a monster file doesn't lay
 * out thousands of lines at once. A trailing hunk band with nothing under it goes.
 */
internal fun shownBlocks(parsed: ParsedDiff, expanded: Boolean): List<DiffBlock> {
    if (expanded) return parsed.blocks
    val shown = mutableListOf<DiffBlock>()
    var lines = 0
    for (block in parsed.blocks) {
        if (block.kind == DiffBlockKind.Code) {
            if (lines + block.lineCount > SOFT_CAP) break
            lines += block.lineCount
        }
        shown += block
    }
    if (shown.size < parsed.blocks.size && shown.lastOrNull()?.kind == DiffBlockKind.Hunk) {
        shown.removeAt(shown.lastIndex)
    }
    return shown
}

private const val SOFT_CAP = 600
