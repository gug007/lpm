package cx.lpm.mobile.feature.automations.list

import cx.lpm.mobile.core.data.automations.AutomationsState
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.job
import java.time.LocalDateTime
import java.time.ZoneOffset
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** One run left out while its automation stays on. */
class AutomationsSkipTest {
    private val now = LocalDateTime.of(2026, 12, 14, 10, 0).toInstant(ZoneOffset.UTC)
    private val clock = AutomationClock(now, ZoneOffset.UTC, Locale.US)
    private val tomorrow = LocalDateTime.of(2026, 12, 15, 2, 0).toEpochSecond(ZoneOffset.UTC)
    private val wednesday = LocalDateTime.of(2026, 12, 16, 2, 0).toEpochSecond(ZoneOffset.UTC)

    private fun row(fields: String, canSkip: Boolean = true) =
        AutomationsState(jobs = listOf(job(fields)), canSkip = canSkip)
            .listState(null, 1, clock).run { pressing + unread + read }.single()

    @Test
    fun `the menu names the run it leaves out`() {
        assertEquals(
            AutomationSkipUi("Tomorrow 02:00", skipped = false),
            row(""""nextFireAt":$tomorrow""").skip
        )
        assertFalse("Skips" in row(""""nextFireAt":$tomorrow""").status)
        assertNull(row(""""nextFireAt":$tomorrow""", canSkip = false).skip)
    }

    @Test
    fun `the row names it beside the run after it, until its time`() {
        val skipped = row(""""skips":$tomorrow,"nextFireAt":$wednesday""")
        assertEquals(AutomationSkipUi("Tomorrow 02:00", skipped = true), skipped.skip)
        assertTrue(" · Skips tomorrow 02:00 · in 2 days" in skipped.status)
        val gone = row(""""skips":1000,"nextFireAt":$tomorrow""")
        assertEquals(AutomationSkipUi("Tomorrow 02:00", skipped = false), gone.skip)
    }

    @Test
    fun `it isn't offered where no run comes by itself`() {
        assertNull(row(""""nextFireAt":$tomorrow,"enabled":false""").skip)
        assertNull(row(""""nextFireAt":null,"schedule":{"mode":"manual"}""").skip)
        assertNull(row(""""nextFireAt":$tomorrow,"paused":{}""").skip)
        assertNull(
            row(""""nextFireAt":$tomorrow,"holds":[{"project":"storefront","copy":"web-2"}]""").skip
        )
    }
}
