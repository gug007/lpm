package cx.lpm.mobile.feature.git.data

import java.time.Instant

/** Review state that outlives the review screen, by project (iOS `GitReviewStore+Drafts`). */
data class ReviewDraftsState(
    val commitDrafts: Map<String, CommitDraft> = emptyMap(),
    /**
     * Files whose diff changed after they were marked viewed, and when: they lose Viewed
     * so a second pass isn't committed unseen. Project → path → time.
     */
    val changedSinceViewed: Map<String, Map<String, Instant>> = emptyMap()
) {
    fun draft(project: String): CommitDraft = commitDrafts[project] ?: CommitDraft()
}
