package cx.lpm.mobile.core.data.startcheck

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.model.StartItem
import cx.lpm.mobile.core.model.strings
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * What each project was started without, chosen with Start anyway, so the same things
 * don't hold it back on every start. Anything new still does (iOS `StartAnyway`).
 */
internal class StartAnyway(private val prefs: AppPreferences) {
    fun known(project: String): Set<String> = all().strings(project).orEmpty().toSet()

    fun remember(project: String, items: List<StartItem>) {
        val ids = (known(project) + items.map { it.id }).sorted().map(::JsonPrimitive)
        prefs.setString(
            PreferenceKeys.START_ANYWAY,
            JsonObject(all() + (project to JsonArray(ids))).toString()
        )
    }

    private fun all(): JsonObject = try {
        prefs.string(PreferenceKeys.START_ANYWAY)
            ?.let { Json.parseToJsonElement(it) as? JsonObject }
    } catch (e: SerializationException) {
        null
    } ?: JsonObject(emptyMap())
}
