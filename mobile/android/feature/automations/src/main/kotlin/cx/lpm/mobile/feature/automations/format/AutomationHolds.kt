package cx.lpm.mobile.feature.automations.format

import java.time.Instant
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.temporal.ChronoUnit
import java.util.Locale

/** "On hold since yesterday", "since 10:32", "since Monday", "since Dec 3". */
fun automationHoldSince(
    since: Long?,
    clock: AutomationClock,
    locale: Locale = Locale.getDefault()
): String {
    if (since == null) return "On hold"
    val date = Instant.ofEpochSecond(since).atZone(clock.zone)
    val ago = ChronoUnit.DAYS.between(
        date.toLocalDate(),
        clock.now.atZone(clock.zone).toLocalDate()
    )
    val format = when {
        ago <= 0 -> DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withLocale(locale)
        ago == 1L -> return "On hold since yesterday"
        ago < DAYS_IN_WEEK -> DateTimeFormatter.ofPattern("EEEE", locale)
        else -> DateTimeFormatter.ofPattern("MMM d", locale)
    }
    return "On hold since ${format.format(date)}"
}

/** What lets a held automation run again; [removing] once its copy is on its way out. */
fun automationHoldText(copy: String, removing: Boolean): String = if (removing) {
    "It runs again once $copy, the last run's copy, is gone."
} else {
    "It runs again once you remove $copy, the last run's copy."
}

private const val DAYS_IN_WEEK = 7
