package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.git.PendingCommit
import cx.lpm.mobile.core.data.git.commitWithoutHooks
import cx.lpm.mobile.feature.git.data.ReviewDraftsStore

/**
 * The commit sheet's answers to a git hook that stopped the commit (the desktop's
 * CommitHookPanel): an agent fixes what it found, try again, or commit without the
 * hooks. [asked] is the commit the sheet holds now, for a stopped one it can't name.
 */
class CommitHookCheck internal constructor(
    private val project: String,
    private val git: GitStore?,
    private val extras: GitExtrasStore?,
    private val drafts: ReviewDraftsStore?,
    private val asked: () -> PendingCommit
) {
    /**
     * Try Again: the stopped commit as it was asked for, files a formatter rewrote
     * going in with it, through the look for secrets as the sheet's own Commit is.
     */
    fun retry() = again { extras?.commit(project, it) }

    fun commitWithoutHooks() = again { git?.commitWithoutHooks(project) }

    /** One whose ticks were lost goes back to the form, which says so. */
    private fun again(commit: (PendingCommit) -> Unit) {
        drafts?.whenPicksRead(project) {
            val stopped = git?.state?.value?.stoppedCommits?.get(project)
            git?.dismissHookFailure(project)
            stopped?.let(commit)
        }
    }

    fun dismiss() {
        git?.dismissHookFailure(project)
    }

    /** What a Fix with … agent is told: the stopped commit and what the hook printed. */
    fun prompt(): String? {
        val s = git?.state?.value ?: return null
        val failure = s.hookFailures[project] ?: return null
        val commit = s.stoppedCommits[project] ?: asked()
        val partial = commit.picks.filter { it.leavesSome }.map { it.path }
        return failure.prompt(commit.message, commit.paths, partial)
    }
}
