package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.model.CommitHookFailure
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

/**
 * A commit a git hook stopped (iOS `GitReviewStore.hookFailures`): the commit sheet's
 * panel in place of the "Commit failed" alert, and the commit as it was asked for,
 * which the panel offers again.
 */
internal class GitCommitHooks(private val mutable: MutableStateFlow<GitState>) {
    /** A commit goes out: the last one's panel goes, and this one is kept. */
    fun asked(project: String, pending: PendingCommit) = mutable.update {
        it.copy(
            commitPushing = if (pending.push) it.commitPushing + project else it.commitPushing,
            hookFailures = it.hookFailures - project,
            stoppedCommits = it.stoppedCommits + (project to pending)
        )
    }

    fun replace(project: String, pending: PendingCommit?) = mutable.update {
        val others = it.stoppedCommits - project
        it.copy(
            stoppedCommits = if (pending == null) others else others + (project to pending)
        )
    }

    fun failed(project: String) = mutable.update { it.copy(commitStops = it.stopsPlus(project)) }

    /** The commit's reply said [hook] stopped it, which its panel now shows. */
    fun stopped(project: String, hook: CommitHookFailure) = mutable.update {
        it.copy(
            commitPushing = it.commitPushing - project,
            hookFailures = it.hookFailures +
                (project to hook.copy(files = it.stoppedCommits[project]?.paths.orEmpty())),
            commitStops = it.stopsPlus(project)
        )
    }

    fun dismiss(project: String) =
        mutable.update { it.copy(hookFailures = it.hookFailures - project) }
}

private fun GitState.stopsPlus(project: String): Map<String, Int> =
    commitStops + (project to (commitStops[project] ?: 0) + 1)

/** The hook panel's Commit Without Hooks: the stopped commit again with `--no-verify`. */
fun GitStore.commitWithoutHooks(project: String) {
    state.value.stoppedCommits[project]?.let { commit(project, it, skipHooks = true) }
}
