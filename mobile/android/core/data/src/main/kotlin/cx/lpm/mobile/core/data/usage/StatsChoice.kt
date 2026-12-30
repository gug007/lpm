package cx.lpm.mobile.core.data.usage

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.model.asObject
import cx.lpm.mobile.core.model.numberLong
import cx.lpm.mobile.core.model.stringMap
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * What the Stats screen was last set to (iOS `StatsChoice`), as the desktop's Stats page
 * remembers it: the period app-wide, and the computer for each Mac, whose own computers it
 * is one of.
 */
data class StatsChoice(
    val days: Int = DEFAULT_DAYS,
    val machines: Map<String, String> = emptyMap()
) {
    fun machine(on: String): String = machines[on] ?: ALL_MACHINES

    /** "All computers" is what a Mac without a pick shows, so it isn't kept. */
    fun picking(machine: String, on: String): StatsChoice =
        copy(machines = if (machine == ALL_MACHINES) machines - on else machines + (on to machine))

    companion object {
        const val DEFAULT_DAYS = 30
    }
}

fun AppPreferences.statsChoice(): StatsChoice {
    val raw = string(PreferenceKeys.STATS_CHOICE) ?: return StatsChoice()
    val o = runCatching { Json.parseToJsonElement(raw) }.getOrNull().asObject()
        ?: return StatsChoice()
    val days = o.numberLong("days")?.toInt()?.takeIf { it in EarlierUsage.Periods }
        ?: return StatsChoice()
    return StatsChoice(days, o.stringMap("machines").orEmpty())
}

fun AppPreferences.saveStatsChoice(choice: StatsChoice) {
    val json = buildJsonObject {
        put("days", choice.days)
        put("machines", JsonObject(choice.machines.mapValues { JsonPrimitive(it.value) }))
    }
    setString(PreferenceKeys.STATS_CHOICE, json.toString())
}
