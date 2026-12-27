package cx.lpm.mobile.core.model

import java.time.DateTimeException
import java.time.Instant
import java.time.LocalDateTime
import java.time.YearMonth
import java.time.ZoneId
import java.util.Locale

/**
 * What the line of a request a plan's limit refused says of that limit: which one it is and
 * when it resets (the desktop's conversation/planLimit.ts, iOS `ConversationPlanLimit`).
 */
object ConversationPlanLimit {
    // "resets 4am (Europe/Paris)", "resets Oct 9 at 5:30pm", and Codex's "try again at
    // Dec 9th, 2026 6:52 PM".
    private val reset = Regex(
        """\b(?:resets|try again at) """ +
            """(?:([a-z]{3})[a-z]* (\d{1,2})(?:st|nd|rd|th)?,?(?: (\d{4}))?,? (?:at )?)?""" +
            """(\d{1,2})(?::(\d{2}))? ?([ap])m\b(?: \(([\w/+-]+)\))?""",
        RegexOption.IGNORE_CASE
    )
    private val epoch = Regex("""limit reached\|(\d{10})\b""")
    private val model = Regex("""\b(opus|sonnet|haiku|fable)\b""", RegexOption.IGNORE_CASE)
    private val weekly = Regex("""\bweekly\b""", RegexOption.IGNORE_CASE)
    private val session = Regex("""\b(?:session|5-hour)\b""", RegexOption.IGNORE_CASE)
    private val months =
        listOf("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")

    /** Which of a plan's limits [text] names: "Weekly limit reached". */
    fun title(text: String): String {
        val model = model.find(text)?.value?.lowercase(Locale.ROOT)
        val name = when {
            model != null -> model.replaceFirstChar { it.uppercase() }
            weekly.containsMatchIn(text) -> "Weekly"
            session.containsMatchIn(text) -> "Session"
            else -> "Usage"
        }
        return "$name limit reached"
    }

    /**
     * When the limit in a line said at [saidAt] resets, in Unix milliseconds; null when it
     * doesn't say. A clock in no zone it knows is read as [here]'s.
     */
    fun resetsAt(text: String, saidAt: Long, here: ZoneId = ZoneId.systemDefault()): Long? {
        epoch.find(text)?.let { return it.groupValues[1].toLong() * 1_000 }
        val said = reset.find(text)?.groupValues ?: return null
        val zone = said[ZONE].takeIf { it.isNotEmpty() }?.let {
            try {
                ZoneId.of(it)
            } catch (_: DateTimeException) {
                null
            }
        }
        val half = if (said[HALF].equals("p", ignoreCase = true)) 12 else 0
        val hour = (said[HOUR].toInt() % 12) + half
        val minute = said[MINUTE].toIntOrNull() ?: 0
        if (minute > 59) return null
        return next(said, hour, minute, saidAt, zone ?: here)
    }

    /**
     * "Resets at 3:00 PM, in 1h 42m.", or once it has: "The limit reset at 3:00 PM."
     * [clock] is the time of [at].
     */
    fun resetWords(
        at: Long,
        clock: String,
        now: Long,
        zone: ZoneId = ZoneId.systemDefault(),
        locale: Locale = Locale.getDefault()
    ): String {
        val moment = LimitStop.whenWords(at, clock, now, zone, locale)
        return if (at > now) {
            "Resets $moment, in ${durationShort((at - now).toDouble())}."
        } else {
            "The limit reset ${moment.replace("Yesterday", "yesterday")}."
        }
    }

    private fun next(
        said: List<String>,
        hour: Int,
        minute: Int,
        saidAt: Long,
        zone: ZoneId
    ): Long? {
        fun LocalDateTime.millis() = atZone(zone).toInstant().toEpochMilli()
        val now = Instant.ofEpochMilli(saidAt).atZone(zone).toLocalDate()
        if (said[MONTH].isEmpty()) {
            val today = now.atTime(hour, minute)
            return today.millis().takeIf { it > saidAt } ?: today.plusDays(1).millis()
        }
        val month = months.indexOf(said[MONTH].lowercase(Locale.ROOT)) + 1
        val day = said[DAY].toInt()
        fun on(year: Int): Long? {
            if (month == 0 || day !in 1..YearMonth.of(year, month).lengthOfMonth()) return null
            return LocalDateTime.of(year, month, day, hour, minute).millis()
        }
        val year = said[YEAR].toIntOrNull()
        if (year != null) return on(year)
        return on(now.year)?.takeIf { it > saidAt } ?: on(now.year + 1)
    }

    private const val MONTH = 1
    private const val DAY = 2
    private const val YEAR = 3
    private const val HOUR = 4
    private const val MINUTE = 5
    private const val HALF = 6
    private const val ZONE = 7
}
