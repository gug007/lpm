package cx.lpm.mobile.core.model

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.TemporalAdjusters
import java.util.Locale

/** What a to-do's "Next on" menu offers (iOS `TodoDayChoice`), in its order. */
enum class TodoDayChoice(val title: String) {
    AnyDay("Any day"),
    Tomorrow("Tomorrow"),
    Monday("Monday"),
    TwoWeeks("In 2 weeks"),
    Month("In a month"),
    Pick("Pick a day…");

    /** The day it stands for; null for no day and for one still to be picked. */
    fun day(today: LocalDate): LocalDate? = when (this) {
        AnyDay, Pick -> null
        Tomorrow -> today.plusDays(1)
        Monday -> today.with(TemporalAdjusters.next(DayOfWeek.MONDAY))
        TwoWeeks -> today.plusWeeks(2)
        Month -> today.plusMonths(1)
    }

    companion object {
        /** The one that stands for [day], a to-do's `nextOn`. */
        fun of(day: String, today: LocalDate): TodoDayChoice = when {
            day.isEmpty() -> AnyDay
            else -> entries.firstOrNull { it.day(today)?.toString() == day } ?: Pick
        }
    }
}

/**
 * Days to-dos wait for (iOS `TodoDay`): "YYYY-MM-DD" on the wire, [LocalDate]'s own
 * text. A label adds the year only a year or more from today, and an unreadable day
 * shows as it came.
 */
object TodoDay {
    fun parse(day: String): LocalDate? = runCatching { LocalDate.parse(day) }.getOrNull()

    /** "Dec 29", under a to-do's title. */
    fun short(day: String, today: LocalDate, locale: Locale = Locale.getDefault()): String =
        label(day, today, "MMM d", locale)

    /** "Tue, Dec 29", in the menu and beside "Next on". */
    fun withWeekday(day: String, today: LocalDate, locale: Locale = Locale.getDefault()): String =
        label(day, today, "EEE, MMM d", locale)

    /** "December 29", read aloud. */
    fun spoken(day: String, today: LocalDate, locale: Locale = Locale.getDefault()): String =
        label(day, today, "MMMM d", locale)

    private fun label(day: String, today: LocalDate, pattern: String, locale: Locale): String {
        val date = parse(day) ?: return day
        val far = date >= today.plusYears(1)
        return DateTimeFormatter.ofPattern(if (far) "$pattern, yyyy" else pattern, locale)
            .format(date)
    }
}
