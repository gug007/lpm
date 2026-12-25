package cx.lpm.mobile.core.data.git

/**
 * Pushes going out again after one that failed under its commit (iOS
 * `GitReviewStore+Push`), with what to say once they're through: they only push, so the
 * commit is never made twice.
 */
internal class GitRepushes(private val notices: GitNotices) {
    private val done = mutableMapOf<String, String>()

    operator fun contains(project: String): Boolean = project in done

    fun begin(project: String, repush: GitOpError.Repush) {
        val (text, after) = when (repush) {
            GitOpError.Repush.Retry -> "Pushing" to "Committed and pushed"
            GitOpError.Repush.PullFirst -> "Pulling, then pushing" to "Pulled and pushed"
        }
        done[project] = after
        notices.show(project, GitNotice(text, busy = true))
    }

    /** It's over: what to say once it's pushed, null for a push of its own. */
    fun end(project: String): String? {
        val after = done.remove(project) ?: return null
        notices.dismissBusy(project)
        return after
    }

    fun reset() = done.clear()
}
