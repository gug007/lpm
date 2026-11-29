package cx.lpm.mobile.core.model

import java.time.LocalDateTime
import java.time.ZoneId
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TalkPlanWhenTest {
    private val zone = ZoneId.of("UTC")
    private fun ms(day: Int, hour: Int, minute: Int = 0) =
        LocalDateTime.of(2026, 11, day, hour, minute).atZone(zone).toInstant().toEpochMilli()

    // A Sunday afternoon.
    private val now = ms(29, 14, 5)
    private val plan = TalkPlan("saas-app", TalkPlace.Copy, "codex", "Update the dependencies", "")

    @Test
    fun `when reads as the row shows it`() {
        assertEquals("Now", plan.whenText(now, zone, Locale.US))
        assertEquals(
            "After its turn",
            plan.copy(whenRun = TalkWhen.Done).whenText(now, zone, Locale.US)
        )
        val tonight = plan.copy(whenRun = TalkWhen.At, at = ms(29, 22))
        val text = tonight.whenText(now, zone, Locale.US)
        assertTrue(text, text.startsWith("Today ") && text.contains("10:00"))
        assertEquals("Tomorrow", talkDayLabel(ms(30, 9), now, zone, Locale.US))
        assertEquals("Wed", talkDayLabel(ms(29, 9) + 3 * 86_400_000L, now, zone, Locale.US))
        val weekly = tonight.copy(repeat = TalkRepeat.Weekly)
        assertTrue(weekly.whenText(now, zone, Locale.US).startsWith("Every Sunday at "))
        assertEquals("Every week", weekly.whenMenuTitle(now))
        assertEquals("Once", tonight.whenMenuTitle(now))
    }

    @Test
    fun `a picked time is kept and a new one starts on the next hour`() {
        val daily = plan.pickWhen(TalkWhenChoice.Daily, now, zone)
        assertEquals(TalkWhen.At, daily.whenRun)
        assertEquals(TalkRepeat.Daily, daily.repeat)
        assertEquals(ms(29, 15), daily.at)
        assertFalse(daily.whenTakesDate)

        val once = daily.pickWhen(TalkWhenChoice.Once, now, zone)
        assertEquals(ms(29, 15), once.at)
        assertTrue(once.whenTakesDate)
        assertEquals(TalkWhenChoice.Once, once.whenChoice)

        val back = once.pickWhen(TalkWhenChoice.Now, now, zone)
        assertEquals(TalkWhen.Now, back.whenRun)
        assertEquals(0, back.at)
        assertEquals(
            listOf(TalkWhenChoice.Now, TalkWhenChoice.Done, TalkWhenChoice.Once),
            TalkWhenChoice.choices(TalkKind.Send)
        )
    }
}
