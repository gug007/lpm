package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.feature.automations.job
import java.time.Instant
import java.time.ZoneOffset
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** What an automation's row says and offers (the desktop's `jobStanding.test.ts`). */
class AutomationStandingTest {
    private val now = Instant.parse("2026-12-14T10:00:00Z")
    private val clock = AutomationClock(now, ZoneOffset.UTC, Locale.US)
    private val ask = """"ask":{"id":"q","questions":[{"id":"1","text":"Ship it?"}]}"""
    private val checksFailed = """"lastResult":"completed","lastVerified":false,""" +
        """"lastVerifyCommand":"pnpm test","lastNote":"Updated **zod** to 4.2 for #431""""

    @Test
    fun `a setup that can't run comes first, then a question, then the last run`() {
        assertEquals(
            AutomationStanding.CantRun,
            automationStanding(job(""""valid":false,"lastResult":"error",$ask"""))
        )
        assertEquals(
            AutomationStanding.NeedsYou,
            automationStanding(job(""""lastResult":"error",$ask"""))
        )
        assertEquals(AutomationStanding.ChecksFailed, automationStanding(job(checksFailed)))
        assertEquals(
            AutomationStanding.Failed,
            automationStanding(job(""""lastResult":"timed-out""""))
        )
        assertNull(automationStanding(job(""""lastResult":"completed","lastVerified":true""")))
        assertNull(automationStanding(job(""""lastResult":"error","running":true""")))
        assertNull(automationStanding(job(""""lastResult":"error","enabled":false""")))
    }

    @Test
    fun `an older Mac's finished run is a good one`() {
        val old = job(""""lastResult":"completed","lastNote":"ok"""")
        assertNull(automationStanding(old))
        assertNull(automationRowChip(old, clock))
        assertEquals("Done", automationLastRunLabel(old))
        assertEquals(AutomationTone.Green, automationLastRunTone(old))
    }

    @Test
    fun `checks failed names the check and offers Retry`() {
        val failed = job(checksFailed)
        assertEquals(
            AutomationRowChip(
                "Checks failed",
                AutomationTone.Red,
                "pnpm test failed after the run · Updated zod to 4.2 for #431"
            ),
            automationRowChip(failed, clock)
        )
        assertEquals(AutomationRowAction.Retry, automationRowAction(failed))
        assertEquals("Checks failed", automationLastRunLabel(failed))
        assertEquals(AutomationTone.Red, automationLastRunTone(failed))
        assertEquals(
            "The check failed after the run",
            automationRowChip(job(""""lastResult":"completed","lastVerified":false"""), clock)?.text
        )
        assertNull(automationRowChip(job("""$checksFailed,"enabled":false"""), clock))
    }

    @Test
    fun `a long check keeps both its ends`() {
        val cut = automationMiddleCut(
            "pnpm --filter storefront exec vitest run --coverage checkout",
            max = 48
        )
        assertEquals("pnpm --filter storefr…st run --coverage checkout", cut)
        assertEquals(48, cut.length)
        assertEquals("pnpm test", automationMiddleCut("pnpm test", max = 48))
    }

    @Test
    fun `one that can't run offers Fix`() {
        val broken = job(""""valid":false,"enabled":false,"error":"bad cron"""")
        assertEquals("Can't run", automationRowChip(broken, clock)?.label)
        assertEquals(AutomationRowAction.Fix, automationRowAction(broken))
        assertEquals(AutomationRowAction.Answer, automationRowAction(job(ask)))
    }

    @Test
    fun `a question holds the runs of the project it was asked in`() {
        assertTrue(automationOnHold(job(ask)))
        assertFalse(automationOnHold(job(""""asks":[{"id":"q","key":"chat-1"}]""")))
        assertFalse(automationOnHold(job("""$ask,"enabled":false""")))
        assertFalse(automationOnHold(job("""$ask,"schedule":{"mode":"manual"}""")))
        val shared = """"targets":["web","api"],"asks":[{"id":"q","project":"web"}]"""
        assertFalse(automationOnHold(job(shared)))
        assertTrue(automationOnHold(job(shared), project = "web"))
        assertFalse(automationOnHold(job(shared), project = "api"))
        assertTrue(automationOnHold(job("""$shared,"archivedTargets":["api"]""")))
    }

    private fun copy(project: String) =
        """{"project":"$project","copy":"$project-2","copyName":"$project-2"}"""

    @Test
    fun `the last run's copy holds its project too`() {
        val shared = job(""""targets":["web","api"],"holds":[${copy("web")}]""")
        assertNull(automationRowHold(shared))
        assertNull(automationRowHold(shared, project = "api"))
        assertEquals(
            "On hold until you remove web-2, the last run's copy",
            automationRowHold(shared, project = "web")
        )
        val both = job(""""targets":["web","api"],"holds":[${copy("web")},${copy("api")}]""")
        assertTrue(automationOnHold(both))
        assertEquals("On hold", automationHoldLabel(both))
        assertEquals(
            "On hold until you remove the 2 copies its last runs left",
            automationRowHold(both)
        )
        val question = """"asks":[{"id":"q","project":"api"}]"""
        val mixed = job(""""targets":["web","api"],"holds":[${copy("web")}],$question""")
        assertTrue(automationOnHold(mixed))
        assertEquals("On hold until you answer", automationRowHold(mixed))
        assertEquals("On hold", automationHoldLabel(mixed, project = "web"))
    }

    @Test
    fun `a hold gives way to a run and goes with its copy`() {
        val held = """"targets":["web"],"holds":[${copy("web")}]"""
        assertNull(automationRowHold(job("""$held,"running":true""")))
        assertNull(automationRowHold(job("""$held,"enabled":false""")))
        val gone = job(""""holds":[],"lastResult":"skipped-pending-copy"""")
        assertNull(automationRowHold(gone))
        assertEquals(AutomationTone.Secondary, automationStatusTone(gone))
        val manual = job("""$held,"schedule":{"mode":"manual"}""")
        assertFalse(automationOnHold(manual))
        assertEquals(
            "On hold until you remove web-2, the last run's copy",
            automationRowHold(manual)
        )
    }

    @Test
    fun `one that keeps failing says how often and when it last worked`() {
        val failed = """"lastResult":"error","lastNote":"No space left""""
        fun chip(streak: String, json: String = failed) =
            automationRowChip(job("""$json,"failedStreak":$streak"""), clock)
        val never = chip("""{"count":4,"workedAt":null}""")
        assertEquals("Failed 4 times in a row", never?.label)
        assertEquals("Has never worked · No space left", never?.text)
        val worked = chip("""{"count":2,"workedAt":${now.epochSecond}}""")
        assertTrue(worked!!.text.startsWith("Last worked today "))
        assertEquals(
            "Problem during the run · No space left",
            chip("""{"count":2}""")?.text
        )
        assertEquals("Failed", chip("""{"count":1,"workedAt":1}""")?.label)
        assertEquals(
            "Has never worked · pnpm test failed after the run · Updated zod to 4.2 for #431",
            chip("""{"count":3,"workedAt":null}""", checksFailed)?.text
        )
    }

    @Test
    fun `a check that found nothing since means it works again`() {
        val failed = """"lastResult":"error","lastRunAt":100"""
        assertNull(automationStanding(job("""$failed,"quietAt":200""")))
        assertEquals(AutomationStanding.Failed, automationStanding(job("""$failed,"quietAt":50""")))
        assertEquals(AutomationStanding.Failed, automationStanding(job(failed)))
    }

    @Test
    fun `a question that decides itself says when`() {
        fun deadline(question: String, expiresIn: Long? = 2_400): String {
            val expires = expiresIn?.let { ""","expiresAt":${now.epochSecond + it}""" }.orEmpty()
            val ask = """"ask":{"id":"q","questions":[{"id":"1",$question}]$expires}"""
            return automationRowChip(job(ask), clock)!!.deadline(now.epochSecond)
        }
        val confirm = """"type":"confirm","text":"Delete 6 previews?","yes":"Delete""""
        assertEquals("Goes with Delete in 40m", deadline("""$confirm,"default":true"""))
        assertEquals("Goes with No in 3h", deadline("""$confirm,"default":false""", 3 * 3_600))
        assertEquals("Closes in 40m", deadline(confirm))
        assertEquals("", deadline(""""text":"Ship it?"""", expiresIn = null))
    }
}
