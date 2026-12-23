package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.data.git.GitExtrasState
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitState
import cx.lpm.mobile.core.model.PictureReview
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.feature.git.data.ReviewDraftsState

/**
 * Changes' Last Turn scope (iOS `GitTurnReviewList`): every file the last turn an agent
 * took changed, as it started against as it left them, read only as the Branch scope is.
 * [ready] is the screen as the uncommitted scope built it.
 */
internal fun turnReviewState(
    ready: GitReviewUiState,
    project: String,
    g: GitState,
    d: ReviewDraftsState,
    e: GitExtrasState,
    folds: Folds,
    parsed: Map<String, ParsedDiff>,
    additions: ReviewAdditions,
    nowSeconds: Long
): GitReviewUiState {
    val turn = e.turns[project]
    val key = GitExtrasStore.turnKey(project)
    val review = reviewFiles(key, turn?.files.orEmpty(), g, d, folds, parsed, additions)
    val overlay = when {
        turn != null -> null

        project in e.turnLoaded -> ReviewOverlay.TurnNothing

        e.turnErrors[project] != null && project !in e.turnLoading ->
            ReviewOverlay.TurnUnreachable

        else -> ReviewOverlay.Skeleton
    }
    return ready.copy(
        overlay = overlay,
        loadError = e.turnErrors[project],
        rows = turn?.let { readOnlyRows(review, it.heading(nowSeconds)) }.orEmpty(),
        turn = turn?.let { PictureReview.Turn(it.base, it.head) },
        added = review.added,
        removed = review.removed,
        canDiscardFiles = false
    )
}
