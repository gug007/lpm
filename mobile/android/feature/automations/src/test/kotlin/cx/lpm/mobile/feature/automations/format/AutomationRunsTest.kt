package cx.lpm.mobile.feature.automations.format

import cx.lpm.mobile.core.model.AutomationLiveRun
import cx.lpm.mobile.core.model.asksOutsideRun
import cx.lpm.mobile.core.model.canRunNow
import cx.lpm.mobile.core.model.isStopping
import cx.lpm.mobile.core.model.runHere
import cx.lpm.mobile.core.model.runningRunAsks
import cx.lpm.mobile.feature.automations.job
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The runs an automation has going, one per project (iOS `AutomationRunsTests`). */
class AutomationRunsTest {
    private val now = 1_000_000L

    private fun shared(json: String = "") = job(
        """"project":"","running":true,"runningSince":999760,"runKind":"prompt",""" +
            """"targets":["saas-app","auth-service","docs-site"]""" +
            if (json.isEmpty()) "" else ",$json"
    )

    private fun run(project: String, json: String = "") =
        """{"project":"$project","since":999760${if (json.isEmpty()) "" else ",$json"}}"""

    private fun going(vararg runs: String) = shared(""""liveRuns":[${runs.joinToString(",")}]""")

    private fun stop(vararg runs: String) = automationStopChoice(going(*runs), "saas-app") { it }

    private fun title(vararg runs: String) =
        automationRunsTitle("saas-app", going(*runs).liveRuns!!, now) { it }

    private val stopping = """"stopping":true"""

    @Test
    fun `Stop names how many runs it ends`() {
        assertEquals(AutomationStopChoice("Stop", "saas-app"), stop(run("saas-app")))
        assertEquals(
            AutomationStopChoice("Stop all 3"),
            stop(run("saas-app"), run("auth-service"), run("docs-site"))
        )
        assertEquals(AutomationStopChoice("Stop in docs-site", "docs-site"), stop(run("docs-site")))
    }

    @Test
    fun `Stop counts only what isn't stopping yet`() {
        assertEquals(
            "Stop all 2",
            stop(run("saas-app", stopping), run("auth-service"), run("docs-site"))?.label
        )
        assertEquals(
            AutomationStopChoice("Stop in docs-site", "docs-site"),
            stop(run("saas-app", stopping), run("docs-site"))
        )
        assertEquals(
            AutomationStopChoice("Stop", disabled = true),
            stop(run("saas-app", stopping))
        )
        assertEquals(
            AutomationStopChoice("Stop all 2", disabled = true),
            stop(run("saas-app", stopping), run("docs-site", stopping))
        )
    }

    @Test
    fun `an older Mac only says that the automation runs`() {
        val old = shared(""""runningStep":"copy","takeOverIn":"saas-app"""")
        assertNull(automationStopChoice(old, "saas-app") { it })
        val here = old.runHere("docs-site")
        assertTrue(here.running)
        assertNull(here.run)
        assertFalse(old.isStopping)
        assertEquals("Copying the project…", automationRunPlaceText(here))
        assertEquals("saas-app", here.takeOverIn)
        assertTrue(old.canRunNow)
    }

    @Test
    fun `a page is about the run in its own project`() {
        val job = going(run("docs-site", """"since":999000,"runningInName":"docs-site-2""""))
        assertFalse(job.runHere("saas-app").running)
        val there = job.runHere("docs-site")
        assertEquals(999_000L, there.since)
        assertEquals("Working in docs-site-2", automationRunPlaceText(there))
    }

    @Test
    fun `the title says where it runs`() {
        assertEquals("Running — 4m", title(run("saas-app")))
        assertEquals("Running", title(run("saas-app", """"since":999990""")))
        assertEquals(
            "Running here and in 1 more project — 4m",
            title(run("saas-app"), run("docs-site"))
        )
        assertEquals(
            "Running here and in 2 more projects — 4m",
            title(run("saas-app"), run("docs-site"), run("auth-service"))
        )
        assertEquals("Running in docs-site — 4m", title(run("docs-site")))
        assertEquals(
            "Running in 2 other projects — 1h 12m",
            title(run("docs-site"), run("auth-service", """"since":995680"""))
        )
        assertEquals("Stopping…", title(run("saas-app", stopping)))
        assertEquals(
            "Stopping here, still running in 1 more project",
            title(run("saas-app", stopping), run("docs-site"))
        )
    }

    @Test
    fun `a stop during the copy says when it ends`() {
        fun note(json: String, kind: String = "prompt") =
            automationStoppingNote(going(run("saas-app", json)).runHere("saas-app"), kind)
        val copying = """$stopping,"runningStep":"copy""""
        assertEquals(
            "It ends as soon as the project is copied. The agent won't start.",
            note(copying)
        )
        assertEquals(
            "It ends as soon as the project is copied. The command won't start.",
            note(copying, "cmd")
        )
        assertNull(note(stopping))
        assertNull(note(""""runningStep":"copy""""))
    }

    @Test
    fun `a run shows its own questions only`() {
        fun ask(id: String, project: String) =
            """{"id":"$id","status":"open","project":"$project","questions":[{"id":"1","text":"Go?"}]}"""
        val asks = """"asks":[${ask("a", "saas-app")},${ask("b", "docs-site")}]"""
        val job = shared(""""liveRuns":[${run("saas-app")},${run("docs-site")}],$asks""")
        assertEquals(listOf("a"), job.runningRunAsks("saas-app").map { it.id })
        assertEquals(listOf("b"), job.asksOutsideRun("saas-app").map { it.id })
        assertEquals(listOf("a", "b"), shared(asks).runningRunAsks("saas-app").map { it.id })
    }

    @Test
    fun `another run going says when the reply box opens again`() {
        val fresh: AutomationLiveRun = going(run("saas-app")).liveRuns!!.single()
        val reply = going(run("saas-app", """"follows":100""")).liveRuns!!.single()
        assertEquals("A newer run is going.", automationOtherRunTitle(fresh))
        assertEquals(
            "Reply when the newer run ends",
            automationOtherRunHint(fresh)
        )
        assertEquals("A reply to another run is going.", automationOtherRunTitle(reply))
        assertEquals(
            "Reply when the other reply ends",
            automationOtherRunHint(reply)
        )
    }
}
