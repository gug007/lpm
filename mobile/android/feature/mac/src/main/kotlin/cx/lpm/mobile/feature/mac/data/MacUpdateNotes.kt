package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.model.LandedUpdate
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/**
 * What this phone has told about one Mac's updates: the release it last saw there, and
 * the update nobody has read about yet, which leaving the app or another update doesn't
 * lose (iOS `MacUpdateNotes`).
 */
internal class MacUpdateNotes(private val preferences: AppPreferences, private val mac: String) {
    /** The release the Mac ran when it last answered here; null when it never has. */
    var seen: String?
        get() = preferences.string(PreferenceKeys.macUpdateSeen(mac))
        set(value) = preferences.setString(PreferenceKeys.macUpdateSeen(mac), value)

    private var unread: LandedUpdate?
        get() = preferences.string(PreferenceKeys.macUpdateNote(mac))?.let(::decode)
        set(value) =
            preferences.setString(PreferenceKeys.macUpdateNote(mac), value?.let(::encode))

    /** The unread note, while the Mac still runs the release it's about. */
    fun unread(version: String?): LandedUpdate? = unread?.takeIf { it.to == version }

    /**
     * The note to keep up until it's closed for the update the Mac says it came back from;
     * null when this phone told it before, watched it stop nothing, or hears from this Mac
     * for the first time.
     */
    fun take(landed: LandedUpdate, watched: Boolean): LandedUpdate? {
        val last = seen
        if (last == landed.to || (last == null && !watched)) return null
        val before = unread
        val note = landed.joinedTo(before)
        if (watched && before == null && !note.stoppedWork) return null
        unread = note
        return note
    }

    fun markRead() {
        unread = null
    }

    private fun decode(json: String): LandedUpdate? =
        runCatching { Json.parseToJsonElement(json) as JsonObject }.getOrNull()
            ?.let(LandedUpdate::parse)

    private fun encode(note: LandedUpdate): String = buildJsonObject {
        put("from", note.from)
        put("to", note.to)
        note.restart?.let {
            putJsonObject("restart") {
                put("kept", it.kept)
                put("stopped", it.stopped)
                put("ended", it.ended)
                put("actions", it.actions)
            }
        }
    }.toString()
}

internal val LandedUpdate.stoppedWork: Boolean
    get() = restart?.let { it.stopped + it.ended + it.actions > 0 } ?: false

/**
 * Two updates with nobody there to read about the first: one note, from the release last
 * read about, with all that stopped on the way.
 */
internal fun LandedUpdate.joinedTo(unread: LandedUpdate?): LandedUpdate {
    if (unread == null || unread.from == to) return this
    if (unread.to == to) return unread
    val before = unread.restart ?: return copy(from = unread.from)
    val last = restart ?: LandedUpdate.Outcome()
    return LandedUpdate(
        from = unread.from,
        to = to,
        restart = last.copy(
            stopped = last.stopped + before.stopped,
            ended = last.ended + before.ended,
            actions = last.actions + before.actions
        )
    )
}

/** The release's own page, as the Mac's What's new opens. */
internal fun releasePage(release: String): String =
    "https://github.com/gug007/lpm/releases/tag/v$release"
