package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.canRunNow
import cx.lpm.mobile.core.model.copyHold
import cx.lpm.mobile.core.model.lastRunWasTurnedAway
import cx.lpm.mobile.core.model.openTargets
import cx.lpm.mobile.feature.automations.entry
import cx.lpm.mobile.feature.automations.job
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * An automation held up by the copy its last run left, and what a command printed (iOS
 * `AutomationHoldsTests`).
 */
class AutomationHoldsTest {
    private val holds =
        """"holds":[{"project":"storefront","copy":"web-2","copyName":"web-2","since":1}]"""

    @Test
    fun `only a working automation with no run going is held`() {
        assertEquals("web-2", job(holds).copyHold("storefront")?.copy)
        assertNull(job(holds).copyHold("api"))
        assertNull(job("""$holds,"enabled":false""").copyHold("storefront"))
        assertNull(job("""$holds,"valid":false""").copyHold("storefront"))
        val running = """$holds,"running":true,"liveRuns":[{"project":"storefront"}]"""
        assertNull(job(running).copyHold("storefront"))
    }

    @Test
    fun `Run now leaves out the projects that are held`() {
        assertFalse(job(holds).canRunNow)
        assertTrue(job(""""holds":[]""").canRunNow)
        val shared = job("""$holds,"project":"","targets":["storefront","api","docs"]""")
        assertTrue(shared.canRunNow)
        assertEquals(listOf("api", "docs"), shared.openTargets)
    }

    @Test
    fun `an older Mac holds nothing and keeps its last result`() {
        val old = job(""""lastResult":"skipped-pending-copy"""")
        assertNull(old.holds)
        assertNull(old.copyHold("storefront"))
        assertTrue(old.canRunNow)
        assertFalse(old.lastRunWasTurnedAway)
        assertTrue(old.copy(holds = emptyList()).lastRunWasTurnedAway)
    }

    @Test
    fun `since when it is held`() {
        val zone = ZoneId.of("Europe/Paris")
        val now = LocalDateTime.of(2026, 12, 25, 14, 0).atZone(zone)
        fun since(daysAgo: Long) = automationHoldSince(
            now.minusDays(daysAgo).toEpochSecond(),
            AutomationClock(now.toInstant(), zone),
            Locale.UK
        )
        assertEquals("On hold", automationHoldSince(null, AutomationClock(now.toInstant(), zone)))
        assertEquals("On hold since 14:00", since(0))
        assertEquals("On hold since yesterday", since(1))
        assertEquals("On hold since Monday", since(4))
        assertEquals("On hold since Dec 3", since(22))
    }

    @Test
    fun `a command's output reads as a terminal left it`() {
        assertEquals(
            "  ok a.test\n100%",
            automationCommandLog("\n\n\u001B[32m  ok\u001B[0m a.test\r\n10%\r50%\r100%\r\n\n")
        )
        assertEquals(
            "29\n30",
            automationCommandTail((1..30).joinToString("\n"), maxLines = 2)
        )
        assertNull(automationCommandLog(" \n\n"))
        assertEquals(
            listOf(listOf(400, 400, 200).joinToString("\n") { "x".repeat(it) } + "\ny"),
            automationCommandPieces("x".repeat(1000) + "\ny")
        )
        assertEquals(3, automationCommandPieces("\n".repeat(250)).size)
    }

    @Test
    fun `only what a command printed is shown as output`() {
        fun shown(json: String = "", kind: String = "cmd") = automationIsCommandOutput(
            entry(1, """"output":"ok"""" + if (json.isEmpty()) "" else ",$json"),
            kind
        )
        assertTrue(shown())
        assertFalse(shown(kind = "prompt"))
        assertFalse(shown(""""session":"s""""))
        assertFalse(shown(""""result":"skipped-overlap""""))
        assertFalse(shown(""""result":"error","output":"Couldn't start""""))
        assertTrue(shown(""""result":"error","output":"a\nb""""))
    }
}
