package cx.lpm.mobile.core.model

import java.time.DateTimeException
import java.time.ZoneId
import java.time.ZoneOffset
import java.util.Locale
import kotlin.math.abs
import kotlinx.serialization.json.JsonObject

/**
 * The time zone a computer's automations follow, as that computer told the Mac: they run
 * by its clock, wherever they're looked at from. A named zone works out its own clock
 * changes; one this phone doesn't know keeps the [offset] it came with, in minutes ahead
 * of UTC.
 */
data class AutomationZone(val name: String, val offset: Int) {
    val zone: ZoneId
        get() = try {
            ZoneId.of(name)
        } catch (_: DateTimeException) {
            ZoneOffset.ofTotalSeconds(offset * 60)
        }

    /** "New York", "UTC", or "UTC+5:30" for a zone without a place to name it by. */
    val label: String
        get() = when {
            name.removePrefix("Etc/") in utcNames -> "UTC"
            name.isEmpty() || name.startsWith("Etc/") -> utcLabel
            else -> name.substringAfterLast('/').replace('_', ' ')
        }

    private val utcLabel: String
        get() {
            if (offset == 0) return "UTC"
            val minutes = abs(offset) % 60
            val rest = if (minutes == 0) "" else String.format(Locale.ROOT, ":%02d", minutes)
            return "UTC${if (offset < 0) "-" else "+"}${abs(offset) / 60}$rest"
        }

    companion object {
        private val utcNames = setOf("UTC", "UCT", "GMT", "Universal", "Zulu", "Greenwich")

        /** The furthest a [ZoneOffset] goes. */
        private const val MAX_OFFSET = 18 * 60

        /** Null from a Mac that doesn't say. */
        fun parse(o: JsonObject?): AutomationZone? {
            val offset = o?.int("offset")?.takeIf { abs(it) <= MAX_OFFSET } ?: return null
            return AutomationZone(o.string("name").orEmpty(), offset)
        }
    }
}
