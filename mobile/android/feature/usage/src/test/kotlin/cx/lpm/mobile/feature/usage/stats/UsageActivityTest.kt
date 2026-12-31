package cx.lpm.mobile.feature.usage.stats

import cx.lpm.mobile.core.model.AgentStats
import cx.lpm.mobile.core.model.UsageDaily
import cx.lpm.mobile.core.model.UsageDailyModel
import cx.lpm.mobile.core.model.UsageTokens
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The Stats screen's bars. */
class UsageActivityTest {
    private val today = LocalDate.of(2026, 10, 1)

    private fun stats(days: Int, daily: List<LocalDate>, hours: List<UsageDaily> = emptyList()) =
        AgentStats(
            generatedAt = 0,
            days = days,
            sessions = 0,
            totals = UsageTokens(0, 0, 0, 0, 0, 0, 0, 0),
            providers = emptyList(),
            projects = emptyList(),
            models = emptyList(),
            daily = daily.map { UsageDaily("$it", 5, 0, 5) },
            recentSessions = emptyList(),
            sources = emptyList(),
            hours = hours
        )

    @Test
    fun `today is shown by the hour over the whole day`() {
        val hours = listOf(UsageDaily("2026-10-01T09", 7, 2, 9))
        val activity = UsageActivity.of(stats(1, listOf(today), hours), 1)!!
        assertTrue(activity.hourly)
        assertEquals(24, activity.count)
        assertEquals(6, activity.stride)
        assertEquals(listOf(UsageActivity.Bar(9, hours.single())), activity.bars)
        assertEquals("9 AM", activity.label(activity.bars.single(), clock24 = false))
        assertEquals("6 AM", hourLabel(6, clock24 = false))
        assertEquals("18", hourLabel(18, clock24 = true))
    }

    @Test
    fun `a picked day says its date, total and cost`() {
        val spent = UsageTokens(5_000_000, 0, 0, 0, 0, 200_000, 0, 5_200_000)
        val day = UsageDaily(
            "2026-10-01",
            15_000_000,
            2_400_000,
            17_400_000,
            listOf(UsageDailyModel("claude", "claude-opus-5-5", spent, false, false))
        )
        val activity = UsageActivity.of(stats(7, emptyList()).copy(daily = listOf(day)), 7)!!
        val bar = activity.bars.single()
        assertEquals("Thu, Oct 1", activity.label(bar, clock24 = false))
        assertEquals("17M · ≈ \$24", bar.total)
        assertEquals("900", UsageActivity.Bar(0, UsageDaily("2026-10-02", 900, 0, 900)).total)
    }

    @Test
    fun `a Mac that says no hours keeps the day`() {
        val activity = UsageActivity.of(stats(1, listOf(today)), 1)!!
        assertFalse(activity.hourly)
        assertEquals(1, activity.count)
        assertNull(UsageActivity.of(stats(7, emptyList()), 7))
    }

    @Test
    fun `all time keeps its latest four weeks`() {
        val days = (29 downTo 0).map { today.minusDays(it.toLong()) }
        val activity = UsageActivity.of(stats(0, days), 0)!!
        assertEquals(28, activity.bars.size)
        assertEquals(7, activity.stride)
    }
}
