package cx.lpm.mobile.feature.projects.remove

import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.projects.MergedCopiesStore
import cx.lpm.mobile.core.model.Project
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

internal data class RemovalLook(
    val copies: List<CopyRemoval>,
    /** Removing waits for the look, though not for long. */
    val holds: Boolean
)

/**
 * Looks at copies about to be removed: what only they have, then whether the commits
 * among it have merged (iOS `CopiesCheck`).
 */
internal class RemovalChecks(
    private val git: GitStore,
    private val merged: MergedCopiesStore,
    copies: List<Project>
) {
    private val names = copies.map { it.name }

    /** [pullRequests] is null until every copy's git status is in. */
    private data class Looking(
        val pullRequests: Map<String, PullRequestCheck>? = null,
        val done: Boolean = false,
        val overdue: Boolean = false
    )

    private val looking = MutableStateFlow(Looking())

    val look: Flow<RemovalLook> = combine(looking, git.state) { l, g ->
        RemovalLook(
            copies = copies.map { copy ->
                CopyRemoval(
                    project = copy,
                    snapshot = g.snapshots[copy.name],
                    checking = copy.name in g.loading || l.pullRequests == null,
                    pullRequest = l.pullRequests?.get(copy.name) ?: PullRequestCheck.Unasked,
                    failed = copy.name in g.loadFailed
                )
            },
            holds = !l.done && !l.overdue
        )
    }

    fun start(scope: CoroutineScope) {
        names.forEach(git::load)
        val patience = scope.launch {
            delay(PATIENCE_MS)
            looking.update { it.copy(overdue = true) }
        }
        scope.launch {
            read()
            looking.update { it.copy(done = true) }
            patience.cancel()
        }
    }

    private suspend fun read() {
        val read = git.state.first { s -> names.none { it in s.loading } }
        val unsure = names.filter { name ->
            val only = read.snapshots[name]?.onlyHere
            name !in read.loadFailed && only?.head != null && only.headCommits > 0
        }
        val before = merged.state.value.answers
        if (unsure.isEmpty() || !merged.lookAgain(unsure)) return found(emptyMap())
        found(unsure.associateWith { PullRequestCheck.Asking })
        val copies = withTimeoutOrNull(LOOKUP_MS) {
            merged.state.first { it.answers != before }.copies
        }.orEmpty()
        found(
            unsure.associateWith { name ->
                PullRequestCheck.Answered(copies.firstOrNull { it.project == name })
            }
        )
    }

    private fun found(pullRequests: Map<String, PullRequestCheck>) =
        looking.update { it.copy(pullRequests = pullRequests) }

    private companion object {
        /** Removing waits for the look, but not for longer than this. */
        const val PATIENCE_MS = 10_000L

        /**
         * The Mac asks GitHub or GitLab about each merged copy in turn. Without an answer
         * by then, their commits are named as only being here.
         */
        const val LOOKUP_MS = 30_000L
    }
}
