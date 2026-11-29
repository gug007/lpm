package cx.lpm.mobile.core.model

import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.util.Locale

/**
 * When a plan runs, as its When row offers it (iOS `TalkPlanWhen`): a new agent now or
 * as an automation, a message now, after the agent's turn or at a time through Send
 * later.
 */
enum class TalkWhenChoice {
    Now,
    Done,
    Once,
    Daily,
    Weekdays,
    Weekly;

    fun title(kind: TalkKind): String = when (this) {
        Now -> "Now"
        Done -> "After its turn"
        Once -> if (kind == TalkKind.Send) "At a time" else "Once, at a time"
        Daily -> "Every day"
        Weekdays -> "Weekdays"
        Weekly -> "Every week"
    }

    companion object {
        fun choices(kind: TalkKind): List<TalkWhenChoice> = if (kind ==
            TalkKind.Send
        ) {
            listOf(Now, Done, Once)
        } else {
            listOf(Now, Once, Daily, Weekdays, Weekly)
        }
    }
}

val TalkPlan.whenChoice: TalkWhenChoice
    get() = when (whenRun) {
        TalkWhen.Now -> TalkWhenChoice.Now

        TalkWhen.Done -> TalkWhenChoice.Done

        TalkWhen.At -> when (repeat) {
            TalkRepeat.Once -> TalkWhenChoice.Once
            TalkRepeat.Daily -> TalkWhenChoice.Daily
            TalkRepeat.Weekdays -> TalkWhenChoice.Weekdays
            TalkRepeat.Weekly -> TalkWhenChoice.Weekly
        }
    }

/** The date matters once or weekly; a daily plan edits its clock alone. */
val TalkPlan.whenTakesDate: Boolean
    get() = whenRun == TalkWhen.At && (repeat == TalkRepeat.Once || repeat == TalkRepeat.Weekly)

/** A time picked by hand starts on the next whole hour. */
fun TalkPlan.pickWhen(
    choice: TalkWhenChoice,
    nowMs: Long,
    zone: ZoneId = ZoneId.systemDefault()
): TalkPlan = when (choice) {
    TalkWhenChoice.Now -> copy(whenRun = TalkWhen.Now, at = 0, repeat = TalkRepeat.Once)

    TalkWhenChoice.Done -> copy(whenRun = TalkWhen.Done, at = 0, repeat = TalkRepeat.Once)

    else -> {
        val next = if (at > nowMs) {
            at
        } else {
            LocalDateTime.ofInstant(Instant.ofEpochMilli(nowMs), zone)
                .plusHours(1)
                .truncatedTo(ChronoUnit.HOURS)
                .atZone(zone)
                .toInstant()
                .toEpochMilli()
        }
        copy(
            whenRun = TalkWhen.At,
            at = next,
            repeat = when (choice) {
                TalkWhenChoice.Daily -> TalkRepeat.Daily
                TalkWhenChoice.Weekdays -> TalkRepeat.Weekdays
                TalkWhenChoice.Weekly -> TalkRepeat.Weekly
                else -> TalkRepeat.Once
            }
        )
    }
}

fun TalkPlan.whenText(
    nowMs: Long,
    zone: ZoneId = ZoneId.systemDefault(),
    locale: Locale = Locale.getDefault()
): String {
    val time = Instant.ofEpochMilli(at).atZone(zone)
    val clock = time.format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withLocale(locale))
    return when (whenChoice) {
        TalkWhenChoice.Now -> "Now"

        TalkWhenChoice.Done -> "After its turn"

        TalkWhenChoice.Once -> "${talkDayLabel(at, nowMs, zone, locale)} $clock"

        TalkWhenChoice.Daily -> "Every day at $clock"

        TalkWhenChoice.Weekdays -> "Weekdays at $clock"

        TalkWhenChoice.Weekly ->
            "Every ${time.dayOfWeek.getDisplayName(TextStyle.FULL, locale)} at $clock"
    }
}

/** The menu's own words while a time is set; the picker beside it holds the time. */
fun TalkPlan.whenMenuTitle(nowMs: Long): String = when {
    whenRun != TalkWhen.At -> whenText(nowMs)
    whenChoice == TalkWhenChoice.Once -> if (kind == TalkKind.Send) "At" else "Once"
    else -> whenChoice.title(kind)
}

/** As the desktop names a day: Today, Tomorrow, a weekday this week, else a date. */
fun talkDayLabel(at: Long, nowMs: Long, zone: ZoneId, locale: Locale): String {
    val day = Instant.ofEpochMilli(at).atZone(zone).toLocalDate()
    val today = Instant.ofEpochMilli(nowMs).atZone(zone).toLocalDate()
    return when (val days = ChronoUnit.DAYS.between(today, day)) {
        0L -> "Today"

        1L -> "Tomorrow"

        -1L -> "Yesterday"

        else -> if (days in 2..6) {
            day.dayOfWeek.getDisplayName(TextStyle.SHORT, locale)
        } else {
            day.format(DateTimeFormatter.ofPattern("MMM d", locale))
        }
    }
}
