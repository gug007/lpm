package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json

/**
 * The folders and computers of the projects list opened or closed on this phone, by the
 * Mac they belong to (iOS `ListFolds`). The Mac isn't told, and one never touched here
 * follows the Mac's own state.
 */
object ListFolds {
    private val format = MapSerializer(
        String.serializer(),
        MapSerializer(String.serializer(), Boolean.serializer())
    )

    fun of(prefs: AppPreferences, mac: String?): Map<String, Boolean> = read(prefs)[mac].orEmpty()

    /** Kept only for the [saved] Macs, so a removed one's go with the next change. */
    fun set(
        prefs: AppPreferences,
        mac: String,
        id: String,
        open: Boolean,
        saved: Collection<String>
    ) {
        val all = read(prefs)
        val next = all.filterKeys { it in saved } + (mac to all[mac].orEmpty() + (id to open))
        prefs.setString(PreferenceKeys.LIST_FOLDS, Json.encodeToString(format, next))
    }

    private fun read(prefs: AppPreferences): Map<String, Map<String, Boolean>> =
        prefs.string(PreferenceKeys.LIST_FOLDS)
            ?.let { runCatching { Json.decodeFromString(format, it) }.getOrNull() }
            .orEmpty()
}
