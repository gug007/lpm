package cx.lpm.mobile.feature.projects.ci

import cx.lpm.mobile.core.data.git.GitAutoState
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.MergedPullRequest

/** Going back to the base branch once its pull request is merged. */
data class BaseSwitch(
    /** The branch the project's folder is on; empty when it isn't on one. */
    val branch: String = "",
    val worktree: Boolean = false,
    val switching: Boolean = false,
    val error: String? = null
) {
    /** What to go back to after [merged], kept while it switches: the branch is another by then. */
    fun baseAfter(merged: MergedPullRequest): String? = merged.baseToSwitch(branch, worktree)
        ?: merged.base.takeIf { switching && it.isNotEmpty() }

    companion object {
        fun of(project: String, snapshot: GitSnapshot?, worktree: Boolean, auto: GitAutoState) =
            BaseSwitch(
                branch = snapshot?.branch?.takeUnless { snapshot.detached }.orEmpty(),
                worktree = worktree,
                switching = project in auto.switching,
                error = auto.switchError[project]
            )
    }
}
