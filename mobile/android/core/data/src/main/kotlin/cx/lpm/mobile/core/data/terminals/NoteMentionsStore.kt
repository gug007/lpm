package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.notesMentions
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.MentionNote
import cx.lpm.mobile.core.model.matching
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** The newest notes of each project, and those last found in it by their words. */
data class NoteMentions(
    val latest: Map<String, List<MentionNote>> = emptyMap(),
    val found: Map<String, List<MentionNote>> = emptyMap()
) {
    /** None on a Mac that can't send them, or whose notes don't open. */
    fun matching(project: String, fragment: String): List<MentionNote> {
        if (!searchable(fragment)) return emptyList()
        val hits = if (fragment.isEmpty()) emptyList() else found[project].orEmpty()
        return (hits + latest[project].orEmpty()).matching(fragment)
    }
}

// Shorter than this is in nearly every note.
private const val MIN_SEARCH = 2

private fun searchable(fragment: String) = fragment.isEmpty() || fragment.length >= MIN_SEARCH

/**
 * The notes the composer's "@" list offers. Read at an "@", for the newest and then for
 * what's typed after it: one read at a time, and after it the one for what was typed
 * meanwhile (iOS `NoteMentionsStore`).
 */
class NoteMentionsStore(private val session: MacSession) : SessionStore {
    private val reads = MacRequests<List<MentionNote>>(TIMEOUT_MS)
    private val mutable = MutableStateFlow(NoteMentions())
    private var reading = false
    private var next: Pair<String, String>? = null

    val state: StateFlow<NoteMentions> = mutable.asStateFlow()

    override fun wire(client: LpmClient) {
        client.onNotesMentions = { reqId, notes -> reads.deliver(reqId, notes) }
    }

    override fun reset() {
        mutable.value = NoteMentions()
        next = null
        reads.failAll()
    }

    override fun onConnectionReset() = reads.failAll()

    suspend fun read(project: String, fragment: String) {
        val client = session.client ?: return
        if (LpmClient.NOTES_MENTIONS_FEATURE !in client.hostFeatures) return
        if (!searchable(fragment)) return
        next = project to fragment
        if (reading) return
        reading = true
        try {
            while (true) {
                val (of, query) = next ?: break
                next = null
                val notes =
                    reads.request { client.notesMentions(of, query, LIMIT, it) }.orEmpty()
                mutable.update {
                    if (query.isEmpty()) {
                        it.copy(latest = it.latest + (of to notes))
                    } else {
                        it.copy(found = it.found + (of to notes))
                    }
                }
            }
        } finally {
            reading = false
        }
    }

    private companion object {
        const val TIMEOUT_MS = 10_000L
        const val LIMIT = 20
    }
}
