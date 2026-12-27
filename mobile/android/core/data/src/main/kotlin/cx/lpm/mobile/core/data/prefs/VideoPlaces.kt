package cx.lpm.mobile.core.data.prefs

import cx.lpm.mobile.core.model.asObject
import cx.lpm.mobile.core.model.number
import cx.lpm.mobile.core.model.string
import kotlin.math.abs
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

/**
 * Where each video was left, by its path on the Mac, so it goes on from there next time
 * (iOS `VideoPlaces`, the desktop's conversation/videoPlace.ts).
 */
class VideoPlaces(private val prefs: AppPreferences) {
    private val places = MutableStateFlow(load())

    /** The second each was left at, the latest last. */
    val all: StateFlow<Map<String, Double>> = places.asStateFlow()

    /** The second [path] was left at; 0 when it isn't partway. */
    fun place(path: String): Double = places.value[path] ?: 0.0

    /** Keeps where [path] has got to of its [length]. [settled] when it won't say more. */
    fun keep(path: String, at: Double, length: Double, settled: Boolean = false) {
        if (length <= 0) return
        val was = place(path)
        val partway = at >= EDGE && length - at >= EDGE
        val same = at == was || (!settled && was > 0 && abs(at - was) < EVERY)
        if (if (partway) same else was == 0.0) return
        val others = places.value - path
        places.value = if (partway) {
            (others + (path to at)).entries.toList().takeLast(KEPT).associate { it.toPair() }
        } else {
            others
        }
        save()
    }

    private fun save() {
        val rows = places.value.map { (path, at) ->
            buildJsonObject {
                put("path", JsonPrimitive(path))
                put("at", JsonPrimitive(at))
            }
        }
        prefs.setString(PreferenceKeys.CONVERSATION_VIDEO_PLACES, JsonArray(rows).toString())
    }

    private fun load(): Map<String, Double> {
        val raw = prefs.string(PreferenceKeys.CONVERSATION_VIDEO_PLACES) ?: return emptyMap()
        val rows = runCatching { Json.parseToJsonElement(raw) }.getOrNull() as? JsonArray
        return rows.orEmpty().mapNotNull { row ->
            val o = row.asObject()
            val path = o?.string("path") ?: return@mapNotNull null
            path to (o.number("at") ?: return@mapNotNull null)
        }.toMap()
    }

    private companion object {
        const val KEPT = 100

        /** This close to its start or end, in seconds, a video isn't partway. */
        const val EDGE = 3.0

        /** How often a playing one is written down, in seconds of it. */
        const val EVERY = 5.0
    }
}
