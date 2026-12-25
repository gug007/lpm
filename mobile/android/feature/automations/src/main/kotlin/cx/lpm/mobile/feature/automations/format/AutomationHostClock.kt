package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.core.model.AutomationZone
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * The clock an automation runs by, when the Mac has said what it is: that of the first
 * computer it lists, else the Mac's own.
 */
class AutomationHostClock private constructor(
    /** "build-server", as the note names it. */
    val computer: String,
    val zone: AutomationZone,
    /** The Mac works its next run out by this same clock. */
    val macsOwn: Boolean
) {
    /**
     * "Times are build-server's (UTC). 09:00 there is 13:00 here." Null for a schedule that
     * names no times and while the clocks agree on every run ahead: two places can share a
     * clock for only part of the year. "Here" is this phone, as [clock] has it.
     */
    fun note(times: AutomationTimes, clock: AutomationClock): String? {
        val there = zone.zone
        val here = clock.zone
        if (there == here) return null
        val now = clock.now.epochSecond
        val first = times.firstSlot(now, there) ?: return null
        val slot = times.firstSlot(now, there) { differ(it.at, there, here) } ?: return null
        val from = if (slot == first) "" else "From ${date(slot.at, there, now)}, "
        val day = slot.at.dayIn(here).compareTo(slot.at.dayIn(there)).let {
            if (it == 0) {
                ""
            } else if (it < 0) {
                ", the day before"
            } else {
                ", the next day"
            }
        }
        return "Times are $computer's (${zone.label}). $from" +
            "${automationClock24(slot.at, there)} there is " +
            "${automationClock24(slot.at, here)} here$day."
    }

    /** "Sun, Nov 1", with the year once it isn't this one. */
    private fun date(seconds: Long, zone: ZoneId, now: Long): String {
        val day = seconds.dayIn(zone)
        val pattern = if (day.year == now.dayIn(zone).year) "EEE, MMM d" else "EEE, MMM d, yyyy"
        return DateTimeFormatter.ofPattern(pattern, Locale.getDefault()).format(day)
    }

    companion object {
        /** [ids] are the hostIds the automation lists, best first. */
        fun of(ids: List<String>, known: List<AutomationMachine>): AutomationHostClock? {
            val mac = known.firstOrNull { it.here }
            val id = AutomationMachines.listed(ids).firstOrNull() ?: mac?.id
            val runner = known.firstOrNull { it.id == id } ?: return null
            val zone = runner.timeZone ?: return null
            return AutomationHostClock(
                computer = if (runner.here) "this Mac" else runner.name.ifEmpty { "another Mac" },
                zone = zone,
                macsOwn = runner.here || mac?.timeZone?.zone == zone.zone
            )
        }

        /** Whether two clocks read differently at a moment. */
        fun differ(seconds: Long, a: ZoneId, b: ZoneId): Boolean {
            val at = Instant.ofEpochSecond(seconds)
            return a.rules.getOffset(at) != b.rules.getOffset(at)
        }
    }
}

internal fun Long.dayIn(zone: ZoneId): LocalDate =
    Instant.ofEpochSecond(this).atZone(zone).toLocalDate()

/** "09:00" by a zone's clock, as schedules write their times. */
internal fun automationClock24(seconds: Long, zone: ZoneId): String =
    DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT)
        .format(Instant.ofEpochSecond(seconds).atZone(zone))
