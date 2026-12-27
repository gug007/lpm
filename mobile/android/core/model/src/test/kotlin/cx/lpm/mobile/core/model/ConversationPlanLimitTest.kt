package cx.lpm.mobile.core.model

import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's planLimit.test.ts. */
class ConversationPlanLimitTest {
    private val here = ZoneId.of("America/New_York")
    private val said = Instant.parse("2026-12-07T23:30:00Z").toEpochMilli()

    private fun resets(line: String, at: Long = said) =
        ConversationPlanLimit.resetsAt(line, at, here)?.let(Instant::ofEpochMilli)?.toString()

    @Test
    fun `names the limit the line does`() {
        val title = ConversationPlanLimit::title
        assertEquals("Session limit reached", title("You've hit your session limit"))
        assertEquals("Session limit reached", title("5-hour limit reached ∙ resets 3pm"))
        assertEquals("Weekly limit reached", title("You've hit your weekly limit"))
        assertEquals("Opus limit reached", title("You've hit your weekly Opus limit"))
        assertEquals("Usage limit reached", title("Claude AI usage limit reached|1812345678"))
    }

    @Test
    fun `reads a clock in the zone it names, the next one after the line`() {
        assertEquals("2026-12-08T03:00:00Z", resets("limit · resets 4am (Europe/Paris)"))
        assertEquals("2026-12-08T23:15:00Z", resets("resets 12:15am (Europe/Paris)"))
        assertEquals("2026-12-08T01:00:00Z", resets("resets 5am (Asia/Yerevan)"))
        assertEquals(
            "2026-07-01T20:00:00Z",
            resets(
                "resets 4pm (America/New_York)",
                Instant.parse("2026-07-01T12:00:00Z").toEpochMilli()
            )
        )
        assertEquals(resets("resets 4am"), resets("resets 4am (Nowhere/Land)"))
    }

    @Test
    fun `reads a day, over the new year and with Codex's words`() {
        assertEquals("2026-12-12T03:00:00Z", resets("resets Dec 12 at 4am (Europe/Paris)"))
        assertEquals("2027-01-02T16:30:00Z", resets("resets Jan 2, 5:30pm (Europe/Paris)"))
        assertEquals(
            LocalDateTime.of(2026, 12, 9, 18, 52).atZone(here).toInstant().toString(),
            resets("You've hit your usage limit, or try again at Dec 9th, 2026 6:52 PM.")
        )
        assertNull(resets("resets Feb 30 at 4am"))
    }

    @Test
    fun `reads the seconds an older Claude Code gave, and knows when nothing says`() {
        assertEquals(
            Instant.ofEpochSecond(1_812_345_678).toString(),
            resets("Claude AI usage limit reached|1812345678")
        )
        assertNull(resets("Opus limit reached ∙ resets Oct 9"))
        assertNull(resets("Claude AI usage limit reached"))
    }

    @Test
    fun `says how long until it resets, then that it did`() {
        val zone = ZoneId.of("UTC")
        val at = Instant.parse("2026-12-09T15:00:00Z").toEpochMilli()
        fun words(now: String) = ConversationPlanLimit.resetWords(
            at,
            "3:00 PM",
            Instant.parse(now).toEpochMilli(),
            zone,
            Locale.US
        )
        assertEquals("Resets at 3:00 PM, in 1h 42m.", words("2026-12-09T13:18:00Z"))
        assertEquals("The limit reset at 3:00 PM.", words("2026-12-09T15:00:00Z"))
        assertEquals("The limit reset yesterday 3:00 PM.", words("2026-12-10T09:00:00Z"))
    }
}
