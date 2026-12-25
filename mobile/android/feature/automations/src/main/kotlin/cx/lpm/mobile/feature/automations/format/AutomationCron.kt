package cx.lpm.mobile.feature.automations.format

import java.time.LocalDate

/**
 * A cron line as the scheduler reads it (jobcron.rs): lists, ranges, steps, month and
 * weekday names, the @daily-style shorthands, and the rule that a day matches either
 * restricted day field.
 */
class AutomationCron private constructor(
    val minutes: Set<Int>,
    val hours: Set<Int>,
    private val dates: Set<Int>,
    private val months: Set<Int>,
    private val weekdays: Set<Int>,
    private val eitherDay: Boolean
) {
    fun matches(day: LocalDate): Boolean {
        if (day.monthValue !in months) return false
        val onDate = day.dayOfMonth in dates
        val onWeekday = day.dayOfWeek.value % DAYS in weekdays
        return if (eitherDay) onDate || onWeekday else onDate && onWeekday
    }

    companion object {
        private const val FIELDS = 5
        private const val DAYS = 7
        private val spaces = Regex("\\s+")
        private val shorthands = mapOf(
            "@yearly" to "0 0 1 1 *",
            "@annually" to "0 0 1 1 *",
            "@monthly" to "0 0 1 * *",
            "@weekly" to "0 0 * * 0",
            "@daily" to "0 0 * * *",
            "@midnight" to "0 0 * * *",
            "@hourly" to "0 * * * *"
        )
        private val monthNames =
            listOf(
                "jan", "feb", "mar", "apr", "may", "jun",
                "jul", "aug", "sep", "oct", "nov", "dec"
            )
        private val dayNames = listOf("sun", "mon", "tue", "wed", "thu", "fri", "sat")

        /** Null for a line the scheduler wouldn't take. */
        fun parse(line: String): AutomationCron? {
            val source = line.trim().lowercase().replace(spaces, " ")
            val fields = (shorthands[source] ?: source).split(" ")
            if (fields.size != FIELDS) return null
            return AutomationCron(
                minutes = values(fields[0], 0..59) ?: return null,
                hours = values(fields[1], 0..23) ?: return null,
                dates = values(fields[2], 1..31) ?: return null,
                months = values(fields[3], 1..12, monthNames) ?: return null,
                weekdays = values(fields[4], 0..DAYS, dayNames)
                    ?.map { it % DAYS }?.toSet() ?: return null,
                eitherDay = !fields[2].startsWith("*") && !fields[4].startsWith("*")
            )
        }

        private fun values(
            text: String,
            range: IntRange,
            names: List<String> = emptyList()
        ): Set<Int>? {
            fun value(word: String): Int? {
                val n = word.toIntOrNull()
                    ?: names.indexOf(word).takeIf { it >= 0 }?.plus(range.first)
                return n?.takeIf { it in range }
            }
            val found = mutableSetOf<Int>()
            for (item in text.split(",")) {
                val span = item.substringBefore("/")
                val stepped = "/" in item
                val step = if (stepped) item.substringAfter("/").toIntOrNull() else 1
                if (step == null || step <= 0) return null
                val low = if (span == "*") range.first else value(span.substringBefore("-"))
                val high = when {
                    span == "*" -> range.last
                    "-" in span -> value(span.substringAfter("-"))
                    stepped -> range.last
                    else -> low
                }
                if (low == null || high == null || low > high) return null
                found += low..high step step
            }
            return found
        }
    }
}
