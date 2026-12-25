package cx.lpm.mobile.feature.projects.ci

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.model.LaunchpadOption
import cx.lpm.mobile.core.model.LaunchpadTab
import cx.lpm.mobile.core.model.asStringMap
import javax.inject.Inject
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** What a project's memory session last continued in. */
internal data class MemoryContinuePick(val id: String, val agent: String)

/**
 * The option Continue in … starts (iOS `MemoryContinue.lead`): the one a session of this
 * project [last] continued in, else the one the New Tab sheet last started ([newTab]),
 * else the first.
 */
internal fun continueLead(
    tabs: List<LaunchpadTab>,
    last: MemoryContinuePick?,
    newTab: String
): LaunchpadOption? {
    val all = tabs.flatMap { it.options }
    val again = last?.let { pick ->
        all.firstOrNull { it.id == pick.id } ?: all.firstOrNull { it.agent == pick.agent }
    }
    return again
        ?: all.firstOrNull { it.id == newTab }
        ?: tabs.firstOrNull()?.primary
        ?: all.firstOrNull()
}

/**
 * What each project's memory sessions last continued in, as iOS keeps it: the project to
 * the agent's id, a line break, and the option's.
 */
class MemoryContinuePicks @Inject constructor(private val prefs: AppPreferences) {
    internal fun last(project: String): Flow<MemoryContinuePick?> = prefs.data
        .map {
            val parts = prefs.stringMap(KEY)[project].orEmpty().split("\n", limit = 2)
            if (parts.size == 2) MemoryContinuePick(id = parts[1], agent = parts[0]) else null
        }
        .distinctUntilChanged()

    internal fun remember(project: String, option: LaunchpadOption) = prefs.setStringMap(
        KEY,
        prefs.stringMap(KEY) + (project to option.agent + "\n" + option.id)
    )
}

private const val KEY = PreferenceKeys.MEMORY_CONTINUE_LAST_USED
