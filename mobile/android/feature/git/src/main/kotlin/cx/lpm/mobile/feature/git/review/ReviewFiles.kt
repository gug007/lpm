package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.data.git.GitDiffKey
import cx.lpm.mobile.core.data.git.GitState
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.model.ReviewComment
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.feature.git.data.CommitDraft
import cx.lpm.mobile.feature.git.data.DiffGapsState
import cx.lpm.mobile.feature.git.data.ReviewDraftsState

/**
 * A scope's folds: the collapse the user chose per file (a file without a choice is
 * collapsed once it's viewed), and the files shown whole.
 */
internal data class Folds(
    val collapsed: Map<String, Boolean> = emptyMap(),
    val expanded: Set<String> = emptySet()
)

/**
 * What's put on the files' diffs here: comments, by scope, their opened gaps, and, while
 * whitespace changes are hidden, the diffs without them.
 */
internal data class ReviewAdditions(
    val comments: Map<String, List<ReviewComment>> = emptyMap(),
    val gaps: DiffGapsState = DiffGapsState(),
    val quiet: Map<String, ParsedDiff> = emptyMap()
)

/**
 * [files] with what's loaded for each under [key], whose diffs and Viewed marks they read,
 * and how much of each goes in [commit].
 */
internal fun reviewFiles(
    key: String,
    files: List<GitFile>,
    g: GitState,
    d: ReviewDraftsState,
    folds: Folds,
    parsed: Map<String, ParsedDiff>,
    additions: ReviewAdditions = ReviewAdditions(),
    commit: CommitDraft? = null
): List<ReviewFile> {
    val changed = d.changedSinceViewed[key].orEmpty()
    val noted = additions.comments[key].orEmpty().groupBy { it.path }
    return files.map { file ->
        val diffKey = GitDiffKey(key, file.path)
        val viewed = g.isViewed(key, file.path)
        ReviewFile(
            file = file,
            result = g.diffs[diffKey],
            error = g.diffError[diffKey],
            parsed = parsed[file.path],
            shown = additions.quiet[file.path] ?: parsed[file.path],
            selected = commit?.includes(file.path) ?: true,
            pick = commit?.picks?.get(file.path),
            viewed = viewed,
            collapsed = folds.collapsed[file.path] ?: viewed,
            expanded = file.path in folds.expanded,
            changedSince = changed[file.path],
            comments = noted[file.path].orEmpty(),
            fileLines = additions.gaps.opened[diffKey]
                ?.takeIf { it.diff == g.diffs[diffKey]?.diff }?.file?.size,
            gapStep = additions.gaps.steps[diffKey]
        )
    }
}

internal val List<ReviewFile>.added: Int get() = sumOf { it.parsed?.addedCount ?: 0 }

internal val List<ReviewFile>.removed: Int get() = sumOf { it.parsed?.removedCount ?: 0 }
