package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationMachine
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.temporal.ChronoUnit
import java.util.Locale

/**
 * When an automation runs next, on the clock it runs by and on this phone's. The Mac works
 * the time out by its own clock, which is the wrong moment for one that runs on a computer
 * with another; that one is worked out here.
 */
class AutomationNextRun private constructor(
    val slot: AutomationSlot,
    /** The runner's zone, once its clock and this phone's read differently then. */
    val zone: ZoneId?,
    private val clock: AutomationClock
) {
    private val here = clock.zone

    /** "in 9 hours", for the page's pill. */
    fun relative(): String = clock.nextRun(slot.at)

    /**
     * "13:00 here, in 9 hours", after a schedule that names the runner's own time. The time
     * comes first: a long row loses its end.
     */
    fun inList(): String {
        if (zone == null) return relative()
        return "${hereDay(zone)}${hours { automationClock24(it, here) }} here, ${relative()}"
    }

    /** "Fri at 9:00 AM (1:00 PM here)", or the plain "Today at 9:00 AM" on one clock. */
    fun onClock(): String {
        val until = slot.untilAt
        if (zone == null && until == null) return clock.clock(slot.at)
        val there = zone ?: here
        val time = if (until == null) {
            "at ${time(slot.at, there)}"
        } else {
            "between ${time(slot.at, there)} and ${time(until, there)}"
        }
        val said = "${day(there)} $time"
        return if (zone ==
            null
        ) {
            said
        } else {
            "$said (${hereDay(zone)}${hours { time(it, here) }} here)"
        }
    }

    private fun hours(text: (Long) -> String): String =
        listOfNotNull(slot.at, slot.untilAt).joinToString("–", transform = text)

    /** "Sat " when the run falls on another day here. */
    private fun hereDay(zone: ZoneId): String =
        if (slot.at.dayIn(here) == slot.at.dayIn(zone)) "" else "${format("EEE", slot.at, here)} "

    /** The day is named, not called today: today there can be tomorrow here. */
    private fun day(zone: ZoneId): String {
        val days = ChronoUnit.DAYS.between(
            clock.now.epochSecond.dayIn(zone),
            slot.at.dayIn(zone)
        )
        return format(if (days < DAYS_IN_WEEK) "EEE" else "MMM d", slot.at, zone)
    }

    private fun time(seconds: Long, zone: ZoneId): String =
        DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withLocale(Locale.getDefault())
            .format(Instant.ofEpochSecond(seconds).atZone(zone))

    private fun format(pattern: String, seconds: Long, zone: ZoneId): String =
        DateTimeFormatter.ofPattern(pattern, Locale.getDefault())
            .format(Instant.ofEpochSecond(seconds).atZone(zone))

    companion object {
        private const val DAYS_IN_WEEK = 7

        /**
         * Null when nothing is coming, or when it can't be told: this phone doesn't hear of
         * another computer's runs, so not whether the one in a window open now has been.
         */
        fun of(
            job: AutomationJob,
            known: List<AutomationMachine>,
            clock: AutomationClock
        ): AutomationNextRun? {
            val next = job.nextFireAt?.takeIf { job.valid && job.enabled } ?: return null
            val host = AutomationHostClock.of(job.machines.map { it.id }, known)
            val times = AutomationTimes.of(job)
            val slot = if (host == null || host.macsOwn || !times.readsClock) {
                AutomationSlot(next)
            } else {
                val now = clock.now.epochSecond
                times.takeUnless { it.needsRunner }?.firstSlot(now, host.zone.zone)
                    ?.takeIf { it.at > now } ?: return null
            }
            val there = host?.zone?.zone?.takeIf {
                times.readsClock && AutomationHostClock.differ(slot.at, it, clock.zone)
            }
            return AutomationNextRun(slot, there, clock)
        }
    }
}
