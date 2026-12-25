package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationJob
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * One run a schedule puts on the calendar, in unix seconds; [untilAt] closes the window
 * its time is drawn from.
 */
data class AutomationSlot(val at: Long, val untilAt: Long? = null)

/**
 * The clock times a schedule names, and the runs they come to by a given zone's clock
 * (the desktop's jobsOccurrences.ts).
 */
class AutomationTimes private constructor(
    private val mode: Mode,
    private val minutes: List<Int> = emptyList(),
    private val untilMinutes: Int? = null,
    private val days: List<String> = emptyList(),
    private val randomDays: Boolean = false,
    private val everySecs: Long = 0,
    private val cron: AutomationCron? = null,
    private val dates: DateRule? = null
) {
    private enum class Mode { Calendar, Cron, Interval, None }

    private class DateRule(job: AutomationJob) {
        val monthDays = job.monthDays
        val lastDay = job.lastDay
        val shortMonthsLast = job.shortMonths == "last"
        val nth = job.nth
        val nthOf = job.nthOf
        val onDates = job.onDates

        fun matches(day: LocalDate): Boolean {
            if (onDates.isNotEmpty()) return day.toString() in onDates
            if (nth.isNotEmpty()) return matchesNth(day)
            if (day.dayOfMonth in monthDays) return true
            val length = day.lengthOfMonth()
            return day.dayOfMonth == length &&
                (lastDay || (shortMonthsLast && monthDays.any { it > length }))
        }

        private fun matchesNth(day: LocalDate): Boolean {
            val candidates = (1..day.lengthOfMonth()).filter { n ->
                val weekday = day.withDayOfMonth(n).dayOfWeek
                when (nthOf) {
                    "day" -> true
                    "weekday" -> weekday < DayOfWeek.SATURDAY
                    else -> weekday.key == nthOf
                }
            }
            val match =
                if (nth == "last") candidates.last() else candidates.getOrNull(NTH.indexOf(nth))
            return day.dayOfMonth == match
        }
    }

    /**
     * Whether the schedule reads the clock at all: a plain gap between runs is the same
     * length everywhere.
     */
    val readsClock: Boolean get() = mode != Mode.None

    /**
     * Whether the times alone don't say when it runs next: random days are drawn where it
     * runs, and a gap is counted from its last run there.
     */
    val needsRunner: Boolean get() = randomDays || mode == Mode.Interval

    /**
     * The first run still ahead by the zone's clock, or whose window is still open, that
     * [fits].
     */
    fun firstSlot(
        after: Long,
        zone: ZoneId,
        fits: (AutomationSlot) -> Boolean = { true }
    ): AutomationSlot? {
        if (!readsClock) return null
        val today = Instant.ofEpochSecond(after).atZone(zone).toLocalDate()
        return (0L..LOOKAHEAD_DAYS).asSequence()
            .flatMap { slots(today.plusDays(it), zone) }
            .filter { it.at > after || (it.untilAt ?: 0) > after }
            .take(MAX_SLOTS)
            .firstOrNull(fits)
    }

    private fun slots(day: LocalDate, zone: ZoneId): List<AutomationSlot> = when (mode) {
        Mode.None -> emptyList()

        Mode.Cron -> if (cron?.matches(day) != true) {
            emptyList()
        } else {
            day.moments(cron.hours.flatMap { h -> cron.minutes.map { h * HOUR + it } }, zone)
        }

        Mode.Interval -> if (!runsOn(day.dayOfWeek)) {
            emptyList()
        } else {
            (day.moment(minutes.first(), zone)..day.moment(untilMinutes ?: LAST_MINUTE, zone))
                .step(everySecs).map { AutomationSlot(it) }
        }

        Mode.Calendar -> if (!(dates?.matches(day) ?: runsOn(day.dayOfWeek))) {
            emptyList()
        } else {
            val at = day.moment(minutes.first(), zone)
            val until = untilMinutes?.let { day.moment(it, zone) }?.takeIf { it > at }
            if (until == null) day.moments(minutes, zone) else listOf(AutomationSlot(at, until))
        }
    }

    private fun runsOn(weekday: DayOfWeek): Boolean = days.isEmpty() || weekday.key in days

    companion object {
        /** How far ahead runs are looked for, and how many of them. */
        private const val LOOKAHEAD_DAYS = 400L
        private const val MAX_SLOTS = 400
        private const val HOUR = 60
        private const val LAST_MINUTE = 24 * HOUR - 1
        private const val MIN_GAP = 60L
        private val NTH = listOf("first", "second", "third", "fourth")
        private val DayOfWeek.key: String get() = name.take(3).lowercase()

        fun of(job: AutomationJob): AutomationTimes = when (job.scheduleMode) {
            "calendar" -> AutomationTimes(
                mode = Mode.Calendar,
                minutes = listOf(job.atMinutes) + job.alsoAtMinutes,
                untilMinutes = job.untilMinutes,
                days = job.days,
                randomDays = job.pickDays > 0,
                dates = DateRule(job).takeIf {
                    it.monthDays.isNotEmpty() || it.lastDay || it.nth.isNotEmpty() ||
                        it.onDates.isNotEmpty()
                }
            )

            "cron" -> AutomationTimes(Mode.Cron, cron = AutomationCron.parse(job.cron))

            "interval" -> if (job.fromMinutes == null && job.days.isEmpty()) {
                AutomationTimes(Mode.None)
            } else {
                AutomationTimes(
                    mode = Mode.Interval,
                    minutes = listOf(job.fromMinutes ?: 0),
                    untilMinutes = job.untilMinutes,
                    days = job.days,
                    everySecs = maxOf(MIN_GAP, job.everySecs.toLong())
                )
            }

            else -> AutomationTimes(Mode.None)
        }

        /** The days and time, or window of it, the editor's form sets. */
        fun daily(atMinutes: Int, untilMinutes: Int?, days: List<String>): AutomationTimes =
            AutomationTimes(Mode.Calendar, listOf(atMinutes), untilMinutes, days)

        /**
         * A clock time as a moment. One the clock skips slides an hour later and one it
         * repeats is the first, like the scheduler's (local_epoch in jobs.rs).
         */
        private fun LocalDate.moment(minutes: Int, zone: ZoneId): Long =
            atStartOfDay().plusMinutes(minutes.toLong()).atZone(zone).toEpochSecond()

        /**
         * A day's clock times in the order they come, each once: one the clock skips can
         * slide onto another or past it.
         */
        private fun LocalDate.moments(minutes: List<Int>, zone: ZoneId): List<AutomationSlot> =
            minutes.map { moment(it, zone) }.distinct().sorted().map { AutomationSlot(it) }
    }
}
