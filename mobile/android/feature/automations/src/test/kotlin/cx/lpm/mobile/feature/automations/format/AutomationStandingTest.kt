package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.feature.automations.job
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** What an automation's row says and offers (the desktop's `jobStanding.test.ts`). */
class AutomationStandingTest {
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
        assertNull(automationRowChip(old))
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
            automationRowChip(failed)
        )
        assertEquals(AutomationRowAction.Retry, automationRowAction(failed))
        assertEquals("Checks failed", automationLastRunLabel(failed))
        assertEquals(AutomationTone.Red, automationLastRunTone(failed))
        assertEquals(
            "The check failed after the run",
            automationRowChip(job(""""lastResult":"completed","lastVerified":false"""))?.text
        )
        assertNull(automationRowChip(job("""$checksFailed,"enabled":false""")))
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
        assertEquals("Can't run", automationRowChip(broken)?.label)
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
}
