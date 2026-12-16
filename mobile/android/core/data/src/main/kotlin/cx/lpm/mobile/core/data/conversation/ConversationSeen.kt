package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.asStrings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive

/**
 * Where the reader got to in each agent tab's conversation, kept on the phone (iOS
 * `ConversationSeen`): a tab opened again marks what came in since with a divider,
 * and opens there. Kept under [PreferenceKeys.CONVERSATION_SEEN] as iOS keeps it, an
 * array of `[terminal, entry]` pairs, the latest tab last (Android: a JSON string).
 */
class ConversationSeen(private val prefs: AppPreferences) {
    /**
     * An open screen's conversation as it opened: what had been seen, and the newest
     * entry once the Mac sent the list. [markedRead]: the session's last entry when the
     * reader marked it read here.
     */
    data class Visit(
        val seen: String?,
        val newest: String? = null,
        val markedRead: String? = null,
        val screens: Int = 1
    )

    private val mutable = MutableStateFlow<Map<String, Visit>>(emptyMap())

    /** The open screens' visits, by terminal. */
    val visits: StateFlow<Map<String, Visit>> = mutable.asStateFlow()

    // Parsed again only when the stored string changes: it loads after the session is
    // built, and another session's store writes the same key.
    private var stored: String? = null
    private var parsed: List<Pair<String, String>> = emptyList()

    /** A screen showing the conversation came up; [end] when it goes. */
    fun begin(terminal: String) = mutable.update { visits ->
        val visit = visits[terminal]
        visits + (terminal to (visit?.copy(screens = visit.screens + 1) ?: Visit(entry(terminal))))
    }

    fun end(terminal: String) = mutable.update { visits ->
        val visit = visits[terminal] ?: return@update visits
        if (visit.screens > 1) {
            visits + (terminal to visit.copy(screens = visit.screens - 1))
        } else {
            visits - terminal
        }
    }

    /**
     * The Mac sent the list: what it had then is what the screen opened on, and what
     * comes in later arrives with the reader watching.
     */
    fun arrived(terminal: String, newest: String?) = mutable.update { visits ->
        val visit = visits[terminal]
        if (visit == null || visit.newest != null || newest == null) {
            visits
        } else {
            visits + (terminal to visit.copy(newest = newest))
        }
    }

    /**
     * The reader has [entry] on screen. Kept only while a screen is open, so what it
     * opened on is settled first.
     */
    fun mark(terminal: String, entry: String) {
        if (terminal !in mutable.value || entry(terminal) == entry) return
        val seen = (pairs().filterNot { it.first == terminal } + (terminal to entry)).takeLast(KEPT)
        val raw = JsonArray(
            seen.map { (t, e) -> JsonArray(listOf(JsonPrimitive(t), JsonPrimitive(e))) }
        ).toString()
        prefs.setString(PreferenceKeys.CONVERSATION_SEEN, raw)
        stored = raw
        parsed = seen
    }

    /** Marked read when [at] was the session's last entry; null once that was taken back. */
    fun markRead(terminal: String, at: String?) = mutable.update { visits ->
        visits[terminal]?.let { visits + (terminal to it.copy(markedRead = at)) } ?: visits
    }

    private fun entry(terminal: String): String? = pairs().lastOrNull {
        it.first == terminal
    }?.second

    private fun pairs(): List<Pair<String, String>> {
        val raw = prefs.string(PreferenceKeys.CONVERSATION_SEEN)
        if (raw != stored) {
            stored = raw
            parsed = raw?.let(::parse).orEmpty()
        }
        return parsed
    }

    private fun parse(raw: String): List<Pair<String, String>> {
        val list = runCatching { Json.parseToJsonElement(raw) as? JsonArray }.getOrNull()
        return list.orEmpty().mapNotNull { pair ->
            pair.asStrings()?.takeIf {
                it.size == 2
            }?.let { (terminal, entry) -> terminal to entry }
        }
    }

    private companion object {
        const val KEPT = 200
    }
}

/**
 * The first entry that came in since the reader last looked, of those the screen
 * opened on.
 */
fun ConversationSeen.Visit.firstNew(items: List<ConversationItem>): String? {
    val seen = seen ?: return null
    val newest = newest ?: return null
    val from = items.indexOfFirst { it.id == seen }
    val to = items.indexOfFirst { it.id == newest }
    if (from < 0 || to < 0 || from >= to) return null
    return items[from + 1].id
}
