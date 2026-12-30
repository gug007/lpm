package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationsPause
import cx.lpm.mobile.feature.automations.job
import java.time.LocalDateTime
import java.time.ZoneOffset
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Every automation paused at once: how long for, and what the rows say meanwhile. */
class AutomationPauseTest {
    private fun at(day: Int, hour: Int, minute: Int = 0) =
        LocalDateTime.of(2026, 12, day, hour, minute).toInstant(ZoneOffset.UTC)

    private fun clock(day: Int, hour: Int, minute: Int = 0) =
        AutomationClock(at(day, hour, minute), ZoneOffset.UTC, Locale.US)

    private val now = clock(14, 10)
    private val next = """"nextFireAt":4102444800"""

    @Test
    fun `the morning is the next nine an hour away or more`() {
        val evening = AutomationPauseChoice.all(clock(14, 21))
        assertEquals(
            listOf("For an hour", "Until tomorrow morning", "Until I resume them"),
            evening.map { it.label }
        )
        assertEquals(
            listOf(at(14, 22).epochSecond, at(15, 9).epochSecond, null),
            evening.map { it.until }
        )
        val night = AutomationPauseChoice.all(clock(15, 2))[1]
        assertEquals("Until this morning", night.label)
        assertEquals(at(15, 9).epochSecond, night.until)
        assertEquals(
            at(16, 9).epochSecond,
            AutomationPauseChoice.all(clock(15, 8, minute = 30))[1].until
        )
    }

    @Test
    fun `a pause says until when`() {
        fun text(until: Long?) = AutomationsPause(until).untilText(now)
        val today = at(14, 11, minute = 12).epochSecond
        val tomorrow = at(15, 9).epochSecond
        assertEquals("until ${now.time(today)}", text(today))
        assertEquals("until tomorrow at ${now.time(tomorrow)}", text(tomorrow))
        assertEquals("", text(null))
    }

    @Test
    fun `a row under a pause says Paused in place of its next run`() {
        val paused = job(""""paused":{},$next""")
        assertTrue(paused.isPaused(now))
        assertTrue(automationStatusText(paused, now).endsWith(" · Paused"))
        assertFalse(job(next).isPaused(now))
        assertFalse("it ran out", job(""""paused":{"until":1}""").isPaused(now))
        assertFalse("it's off anyway", job(""""paused":{},"enabled":false""").isPaused(now))
        assertFalse(job(""""paused":{},"schedule":{"mode":"manual"}""").isPaused(now))
        assertFalse(
            "the copy holds it up first",
            job(""""paused":{},"holds":[{"project":"storefront","copy":"web-2"}]""").isPaused(now)
        )
    }

    @Test
    fun `a new automation says what it does first`() {
        assertEquals("Created", automationCreatedText(null, emptyList(), now))
        assertEquals(
            "Created. Runs only when you start it.",
            automationCreatedText(job(""""schedule":{"mode":"manual"}"""), emptyList(), now)
        )
        assertEquals(
            "Created. Automations are paused.",
            automationCreatedText(job(""""paused":{},$next"""), emptyList(), now)
        )
        val tomorrow = at(15, 3).epochSecond
        assertEquals(
            "Created. First run tomorrow at ${now.time(tomorrow)}.",
            automationCreatedText(job(""""nextFireAt":$tomorrow"""), emptyList(), now)
        )
        assertEquals("Fri at 3:00 AM", automationDayInSentence("Fri at 3:00 AM"))
    }
}
