package cx.lpm.mobile.core.data.git

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.searchGitHistory
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.HistoryCommit
import cx.lpm.mobile.core.model.HistoryPage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

/** The History screen's search: the branch's commits the Mac finds for what's typed. */
data class GitHistorySearch(
    /** As it was asked for, so an answer to an earlier one is told apart. */
    val query: String,
    /** What an earlier search found stays up until this one's answer. */
    val commits: List<HistoryCommit>? = null,
    val hasMore: Boolean = false,
    val error: String? = null,
    val searching: Boolean = true
)

/** The search half of [GitHistoryStore]. */
internal class GitHistorySearches(
    private val session: MacSession,
    private val state: MutableStateFlow<GitHistoryState>,
    private val timeout: GenerationTimeout<String>,
    private val lateAnswer: String
) {
    val available: Boolean
        get() = session.client?.hostFeatures
            ?.contains(LpmClient.GIT_HISTORY_SEARCH_FEATURE) == true

    fun search(project: String, text: String) {
        val query = text.trim()
        if (query.isEmpty()) {
            timeout.cancel(key(project))
            state.update { it.copy(searches = it.searches - project) }
            return
        }
        val before = state.value.searches[project]
        set(
            project,
            GitHistorySearch(query, before?.commits, before?.hasMore ?: false)
        )
        session.client?.searchGitHistory(project, query)
        timeout.arm(key(project), TIMEOUT_MS) { apply(project, query, null, lateAnswer) }
    }

    fun apply(project: String, query: String, page: HistoryPage?, error: String?) {
        if (state.value.searches[project]?.query != query) return
        timeout.cancel(key(project))
        set(
            project,
            GitHistorySearch(
                query = query,
                commits = page?.commits,
                hasMore = page?.hasMore ?: false,
                error = if (page == null) error else null,
                searching = false
            )
        )
    }

    /** The link came back: what was still on its way went with the old one. */
    fun onConnectionReset() {
        state.value.searches.forEach { (project, asked) ->
            if (asked.searching) search(project, asked.query)
        }
    }

    private fun set(project: String, search: GitHistorySearch) =
        state.update { it.copy(searches = it.searches + (project to search)) }

    private fun key(project: String) = "search\n$project"

    private companion object {
        const val TIMEOUT_MS = 30_000L
    }
}
