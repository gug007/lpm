package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.runHere
import cx.lpm.mobile.feature.automations.entry
import cx.lpm.mobile.feature.automations.job
import java.time.Instant
import java.time.ZoneOffset
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** What a finished run's page offers. */
class AutomationRunAgainTest {
    private val asked =
        """"asks":[{"id":"q","askedAt":1,"status":"open","project":"storefront",""" +
            """"questions":[{"id":"1","text":"Ship it?"}]}]"""

    @Test
    fun `only the newest run that went wrong is offered again`() {
        val failed = automationThreads(
            listOf(entry(1, """"result":"error""""), entry(2, """"result":"timed-out""""))
        )
        assertTrue(automationOffersRunAgain(failed, failed[1]))
        assertFalse(automationOffersRunAgain(failed, failed[0]))
        for (run in listOf(""""result":"canceled"""", """"verified":false""")) {
            val one = automationThreads(listOf(entry(1, run)))
            assertTrue(run, automationOffersRunAgain(one, one[0]))
        }
        val done = automationThreads(listOf(entry(1)))
        assertFalse(automationOffersRunAgain(done, done[0]))
    }

    @Test
    fun `a run turned away or an answer's command isn't a newer run`() {
        val runs = automationThreads(
            listOf(
                entry(1, """"result":"error""""),
                entry(2, """"result":"skipped-pending-copy""""),
                entry(3, """"onAnswer":true""")
            )
        )
        assertTrue(automationOffersRunAgain(runs, runs[0]))
    }

    @Test
    fun `Run again says what holds it`() {
        fun blocked(json: String, project: String = "storefront") =
            automationRunAgainBlocked(job(json), project)
        assertNull(blocked(""))
        assertEquals("Turn it on to run it", blocked(""""enabled":false"""))
        assertEquals("Fix its settings first", blocked(""""valid":false"""))
        assertEquals("Answer or skip its question first", blocked(asked))
        assertNull(blocked("""$asked,"targets":["storefront","blog"]""", project = "blog"))
        assertEquals("It's already running", blocked(""""running":true"""))
        assertEquals(
            "Remove the last run's copy first",
            blocked(""""holds":[{"project":"storefront","copy":"storefront-2"}]""")
        )
    }

    @Test
    fun `a live run says when it started and what started it`() {
        val now = Instant.parse("2026-12-14T10:00:00Z")
        val clock = AutomationClock(now, ZoneOffset.UTC, Locale.US)
        val since = now.epochSecond - 600
        fun text(run: String): String? {
            val live = """"running":true,"liveRuns":[{"project":"storefront"$run}]"""
            return automationRunStartText(job(live).runHere("storefront"), clock)
        }
        assertNull(text(""))
        assertEquals("Run started ${clock.time(since)}", text(""","since":$since"""))
        assertEquals(
            "Run started ${clock.time(since)} · Run by hand",
            text(""","since":$since,"startedBy":"Run by hand"""")
        )
    }
}
