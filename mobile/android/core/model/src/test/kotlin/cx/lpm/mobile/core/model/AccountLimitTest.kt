package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AccountLimitTest {
    private val now = 1_792_065_600_000.0

    private fun window(used: Double, minutes: Long?) =
        LimitWindow(used, minutes?.let { (now / 1000).toLong() + it * 60 } ?: 0)

    private fun reading(weekly: LimitWindow?, fiveHour: LimitWindow?, noFiveHour: Boolean = false) =
        ProviderLimits("claude", "work", null, fiveHour, weekly, now.toLong(), noFiveHour)

    private fun limit(weekly: LimitWindow?, fiveHour: LimitWindow?, noFiveHour: Boolean = false) =
        accountLimit(reading(weekly, fiveHour, noFiveHour), now)

    @Test
    fun `an account with room has no line`() {
        assertNull(accountLimit(null, now))
        assertNull(limit(null, null))
        assertNull(limit(window(89.9, 60), window(40.0, 60)))
        assertNull(limit(window(Double.NaN, 60), window(Double.NaN, 60)))
    }

    @Test
    fun `a limit that is used up comes before one that is close`() {
        assertEquals(
            AccountLimit("5-hour limit hit, resets in 1h 45m", hit = true),
            limit(window(97.0, 120), window(100.0, 105))
        )
    }

    @Test
    fun `of two used up, the one it waits longest for`() {
        assertEquals(
            "Weekly limit hit, resets in 2d 2h",
            limit(window(100.0, 50 * 60), window(100.0, 105))?.text
        )
        assertEquals(
            "5-hour limit hit, resets in 1h 45m",
            limit(window(100.0, 30), window(104.0, 105))?.text
        )
        assertEquals("Weekly limit hit", limit(window(100.0, null), window(100.0, 105))?.text)
    }

    @Test
    fun `close to a limit names the fullest window`() {
        assertEquals(
            AccountLimit("93% of 5-hour limit, resets in 1h 25m", hit = false),
            limit(window(91.0, 600), window(93.4, 85))
        )
        assertEquals(
            "97% of weekly limit, resets in 2h",
            limit(window(97.0, 120), window(12.0, 85))?.text
        )
        assertEquals(
            "90% of weekly limit, resets in 1h",
            limit(window(90.0, 60), window(90.0, 60))?.text
        )
    }

    @Test
    fun `a window past its reset, or left out by the plan, says nothing`() {
        assertNull(limit(window(30.0, 600), window(100.0, -1)))
        assertNull(limit(window(30.0, 600), window(100.0, 60), noFiveHour = true))
    }

    @Test
    fun `only signed-in accounts are named, each from its own reading`() {
        val snapshot = LimitsSnapshot(
            mapOf(
                "codex" to reading(window(96.0, 60), null),
                "codex:team" to reading(window(100.0, 60), null),
                "codex:old" to reading(window(100.0, 60), null)
            ),
            claudeEnabled = true,
            nowMs = now
        )
        val accounts = listOf(
            CodexAccountInfo("default", null, true, ""),
            CodexAccountInfo("team", "Team", true, ""),
            CodexAccountInfo("side", "Side", true, ""),
            CodexAccountInfo("old", "Old laptop", false, "")
        )
        assertEquals(
            mapOf(
                "default" to AccountLimit("96% of weekly limit, resets in 1h", hit = false),
                "team" to AccountLimit("Weekly limit hit, resets in 1h", hit = true)
            ),
            accountLimits(snapshot, "codex", accounts, now)
        )
    }
}
