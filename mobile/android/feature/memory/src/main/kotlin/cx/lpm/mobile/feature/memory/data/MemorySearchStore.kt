package cx.lpm.mobile.feature.memory.data

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.searchMemory
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.MemorySearchHit
import cx.lpm.mobile.core.model.trimmingWhitespace
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class MemorySearchAnswer(
    val query: String,
    val hits: List<MemorySearchHit> = emptyList(),
    val error: String? = null
)

/** The Mac's last answer per project. */
data class MemorySearchState(val answers: Map<String, MemorySearchAnswer> = emptyMap()) {
    /** What the Mac said about [query], null until it answers. */
    fun answer(project: String, query: String): MemorySearchAnswer? =
        answers[project]?.takeIf { it.query == query.trimmingWhitespace() }
}

/**
 * The Mac's half of a memory search (iOS `MemorySearchStore`), reached through
 * [MemoryStore.search]: the list holds only the start of each session's text, so the Mac
 * looks through the rest. An older Mac isn't asked, and what the phone holds stands alone.
 */
class MemorySearchStore(private val session: MacSession) {
    private val mutable = MutableStateFlow(MemorySearchState())
    val state: StateFlow<MemorySearchState> = mutable.asStateFlow()

    private val asked = mutableMapOf<String, String>()
    private val timeout = GenerationTimeout<String>(session.scope)

    /** Whether the Mac looks through the whole text of each session. */
    val searchesText: Boolean
        get() = session.client?.hostFeatures?.contains(LpmClient.MEMORY_SEARCH_FEATURE) == true

    fun ask(project: String, text: String) {
        val query = text.trimmingWhitespace()
        if (!searchesText || query.isEmpty()) return clear(project)
        asked[project] = query
        session.client?.searchMemory(project, query)
        timeout.arm(project, TIMEOUT_MS) { apply(project, query, null, TIMED_OUT) }
    }

    fun clear(project: String) {
        timeout.cancel(project)
        asked.remove(project)
        mutable.update { it.copy(answers = it.answers - project) }
    }

    /** The sessions changed on the Mac, so what a search found may have too. */
    fun listChanged(project: String) {
        asked[project]?.let { ask(project, it) }
    }

    /** The Mac's answer is still to come, so finding nothing yet says nothing. */
    fun searching(project: String, query: String): Boolean = searchesText &&
        query.trimmingWhitespace().isNotEmpty() &&
        state.value.answer(project, query) == null

    fun apply(project: String, query: String, hits: List<MemorySearchHit>?, error: String?) {
        if (asked[project] != query) return
        timeout.cancel(project)
        val answer = MemorySearchAnswer(query, hits.orEmpty(), error)
        mutable.update { it.copy(answers = it.answers + (project to answer)) }
    }

    /** The socket was replaced, and an answer still due with it: ask again. */
    fun onConnectionReset() {
        timeout.cancelAll()
        for ((project, query) in asked.toMap()) {
            if (state.value.answers[project]?.query != query) ask(project, query)
        }
    }

    fun reset() {
        timeout.cancelAll()
        asked.clear()
        mutable.value = MemorySearchState()
    }

    private companion object {
        const val TIMEOUT_MS = 25_000L
        const val TIMED_OUT = "Search timed out. Try again."
    }
}
