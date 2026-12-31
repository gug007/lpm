package cx.lpm.mobile.feature.usage.stats

import cx.lpm.mobile.core.model.AgentStats
import cx.lpm.mobile.core.model.UsageDaily
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * What the Stats screen's bars show (iOS `UsageActivityChart`): each agent's tokens by day,
 * or by hour for today, on an axis of [count] days from [first] or of the whole day's hours,
 * so the ones still to come stay empty.
 */
data class UsageActivity(
    val hourly: Boolean,
    val first: LocalDate,
    val count: Int,
    val bars: List<Bar>
) {
    /** One day's or hour's bar: Claude's tokens stacked under Codex's. */
    data class Bar(val index: Int, val usage: UsageDaily) {
        val id: String get() = usage.date
        val claude: Long get() = usage.claudeTokens
        val codex: Long get() = usage.codexTokens

        /** "17M · ≈ $25"; the tokens alone when no price is known. */
        val total: String
            get() {
                val cost = estimateDailyCost(usage.models)
                val tokens = formatTokenCount(usage.totalTokens)
                return if (cost > 0) "$tokens · ≈ ${formatUsd(cost)}" else tokens
            }
    }

    val peak: Long get() = bars.maxOfOrNull { it.claude + it.codex } ?: 0

    /** Every how many days or hours the axis is marked. */
    val stride: Int get() = if (hourly) HOUR_STRIDE else dayStride(count)

    /** What [bar] goes by: "Wed, Dec 23", or the hour for today's. */
    fun label(bar: Bar, clock24: Boolean): String = if (hourly) {
        hourLabel(bar.index, clock24)
    } else {
        first.plusDays(bar.index.toLong()).weekdayLabel()
    }

    companion object {
        /** Null without a day to show. The longest period keeps its latest four weeks. */
        fun of(stats: AgentStats, days: Int): UsageActivity? {
            val shown = if (days == 0) stats.daily.takeLast(ALL_TIME_DAYS) else stats.daily
            val dated = shown.mapNotNull { day -> parseUsageDate(day.date)?.let { it to day } }
            val first = dated.minOfOrNull { it.first } ?: return null
            val hours = if (days == 1 && stats.days == 1) stats.hours else emptyList()
            // Computers in other time zones each count by their own clock.
            val timed = hours.mapNotNull { hour ->
                hour.date.takeLast(2).toIntOrNull()?.takeIf { it in 0 until HOURS }?.let {
                    it to
                        hour
                }
            }
            if (timed.isNotEmpty()) {
                return UsageActivity(true, first, HOURS, timed.map { (at, hour) -> Bar(at, hour) })
            }
            return UsageActivity(
                hourly = false,
                first = first,
                count = ChronoUnit.DAYS.between(first, dated.maxOf { it.first }).toInt() + 1,
                bars = dated.map { (date, day) ->
                    Bar(ChronoUnit.DAYS.between(first, date).toInt(), day)
                }
            )
        }

        private const val ALL_TIME_DAYS = 28
        private const val HOURS = 24
        private const val HOUR_STRIDE = 6
    }
}
