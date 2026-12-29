package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Where the projects list shows an automation at work, and what is new in each project. */
class AutomationAtWorkTest {
    private fun job(json: String): AutomationJob {
        val base = """{"id":"triage","project":"web","label":"Triage","valid":true,""" +
            """"enabled":true,"schedule":{"mode":"calendar","atMinutes":540}}"""
        fun parse(text: String) = Json.parseToJsonElement(text) as JsonObject
        return AutomationJob.parse(JsonObject(parse(base) + parse("{$json}")))
    }

    private fun live(run: String) = """"running":true,"liveRuns":[{"project":"web",$run}]"""

    @Test
    fun `automations at work sit under their project, the ones that need you first`() {
        val asked = """"asks":[{"id":"q","askedAt":50,"status":"open","project":"web","at":40,""" +
            """"questions":[{"id":"1","text":"Ship it?"}]}]"""
        val lines = automationsAtWork(
            listOf(
                job(""""id":"late",${live(""""since":20""")}"""),
                job(""""id":"early",${live(""""since":10,"stopping":true""")}"""),
                job(""""id":"asks",$asked"""),
                job(""""id":"idle"""")
            ),
            listed = setOf("web")
        )
        assertEquals(setOf("web"), lines.keys)
        val web = lines.getValue("web")
        assertEquals(listOf("asks", "early", "late"), web.map { it.jobId })
        assertEquals(listOf(50L, 10L, 20L), web.map { it.since })
        assertEquals(
            listOf("Waiting for your answer", "Stopping…", "Running"),
            web.map { it.stateLabel }
        )
    }

    @Test
    fun `a run in a copy shows under the copy once it's listed`() {
        val copying = listOf(job(live(""""since":1,"runningIn":"web-2"""")))
        val listed = automationsAtWork(copying, setOf("web", "web-2"))
        assertEquals(setOf("web-2"), listed.keys)
        assertEquals("web", listed.getValue("web-2").single().project)
        assertEquals(setOf("web"), automationsAtWork(copying, setOf("web")).keys)
    }

    @Test
    fun `a standalone run has no project to sit under`() {
        val alone = """"project":"","standalone":true,"running":true,""" +
            """"liveRuns":[{"project":"","since":1}]"""
        assertTrue(automationsAtWork(listOf(job(alone)), setOf("web")).isEmpty())
    }

    @Test
    fun `what is new is counted by project`() {
        val shared = """"targets":["web","api"],"unread":3,""" +
            """"unreadIn":[{"project":"api","count":3}]"""
        assertEquals(mapOf("api" to 3), job(shared).unreadIn)
        assertNull(job(""""unread":1""").unreadIn)
    }

    @Test
    fun `a streak tells never worked from not known, and a run what started it`() {
        fun worked(streak: String) = job(""""failedStreak":$streak""").failedStreak?.worked
        assertEquals(AutomationStreak.Worked.Never, worked("""{"count":4,"workedAt":null}"""))
        assertEquals(AutomationStreak.Worked.Unknown, worked("""{"count":4}"""))
        assertEquals(AutomationStreak.Worked.At(7), worked("""{"count":4,"workedAt":7}"""))
        fun entry(json: String) =
            AutomationHistoryEntry.parse(Json.parseToJsonElement(json) as JsonObject)
        val went = entry("""{"at":1,"startedBy":"CI failed on main","terminalIn":"web"}""")
        assertEquals("CI failed on main", went.startedBy)
        assertEquals("web", went.terminalIn)
        assertEquals("", entry("""{"at":1}""").startedBy)
    }
}
