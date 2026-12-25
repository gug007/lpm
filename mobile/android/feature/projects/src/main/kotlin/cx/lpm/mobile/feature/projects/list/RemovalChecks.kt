package cx.lpm.mobile.feature.projects.list

import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.projects.MergedCopiesStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Reads what only the copies about to be removed have, then whether the commits among it
 * have merged (iOS `RemoveCopiesQuestion`).
 */
internal class RemovalChecks(
    private val git: GitStore,
    private val merged: MergedCopiesStore,
    private val scope: CoroutineScope
) {
    /** [pullRequests] is null until every copy's git status is in. */
    private data class Looking(
        val names: List<String> = emptyList(),
        val pullRequests: Map<String, PullRequestCheck>? = null
    )

    private val looking = MutableStateFlow(Looking())
    private var job: Job? = null

    val checks: Flow<Map<String, CopyRemovalCheck>> = combine(looking, git.state) { l, g ->
        l.names.associateWith {
            CopyRemovalCheck(
                snapshot = g.snapshots[it],
                checking = it in g.loading || l.pullRequests == null,
                pullRequest = l.pullRequests?.get(it) ?: PullRequestCheck.Unasked,
                failed = it in g.loadFailed
            )
        }
    }

    fun start(names: List<String>) {
        job?.cancel()
        looking.value = Looking(names)
        names.forEach(git::load)
        job = scope.launch { look(names) }
    }

    fun end() {
        job?.cancel()
        looking.value = Looking()
    }

    private suspend fun look(names: List<String>) {
        val read = git.state.first { s -> names.none { it in s.loading } }
        val unsure = names.filter { name ->
            val only = read.snapshots[name]?.onlyHere
            name !in read.loadFailed && only?.head != null && only.headCommits > 0
        }
        val before = merged.state.value.answers
        if (unsure.isEmpty() || !merged.lookAgain(unsure)) return found(names, emptyMap())
        found(names, unsure.associateWith { PullRequestCheck.Asking })
        val copies = withTimeoutOrNull(LOOKUP_MS) {
            merged.state.first { it.answers != before }.copies
        }.orEmpty()
        val answers = unsure.associateWith { name ->
            PullRequestCheck.Answered(copies.firstOrNull { it.project == name })
        }
        found(names, answers)
    }

    private fun found(names: List<String>, pullRequests: Map<String, PullRequestCheck>) {
        looking.value = Looking(names, pullRequests)
    }

    private companion object {
        /**
         * The Mac asks GitHub or GitLab about each merged copy in turn. Without an answer
         * by then, their commits are named as only being here.
         */
        const val LOOKUP_MS = 30_000L
    }
}
