package cx.lpm.mobile.feature.automations.editor

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class JobScopeRulesTest {
    private val prompt = JobEditorDraft(prompt = "Look")
    private val action = JobEditorDraft(runMode = RunMode.Action, action = "deploy")

    @Test
    fun `a week with no day picked waits for one`() {
        assertFalse(prompt.missesDays)
        val weekly = prompt.copy(label = "Docs", weekly = true)
        assertTrue(weekly.missesDays)
        assertEquals("Pick at least one day.", weekly.validationError())
        assertFalse(weekly.copy(days = listOf("mon")).missesDays)
        assertFalse(weekly.copy(scheduleMode = ScheduleMode.Interval).missesDays)
    }

    @Test
    fun `every project says why it can't`() {
        assertNull(prompt.everyProjectProblem(on = "", tracker = ""))
        assertEquals(
            "An action belongs to one project",
            action.everyProjectProblem(on = "", tracker = "")
        )
        val event =
            prompt.copy(keptSchedule = JsonObject(mapOf("on" to JsonPrimitive("mailReceived"))))
        assertEquals(
            "An email starts one run, not one in each project",
            event.everyProjectProblem(on = "mailReceived", tracker = "")
        )
        assertNotNull(event.everyProjectProblem(on = "issueLabeled", tracker = "linear"))
        assertNull(event.everyProjectProblem(on = "issueLabeled", tracker = ""))
        assertNull(event.everyProjectProblem(on = "ciFailed", tracker = ""))
        assertNull(
            "it already does",
            event.copy(everyProject = true).everyProjectProblem(on = "mailReceived", tracker = "")
        )
    }

    @Test
    fun `an agent that isn't installed is named, picked or as the default`() {
        val missing = listOf("codex")
        assertEquals("codex", prompt.copy(agent = "codex").missingAgent(missing, "claude"))
        assertEquals("codex", prompt.missingAgent(missing, "codex"))
        assertNull(prompt.missingAgent(missing, "claude"))
        assertNull(action.missingAgent(missing, "codex"))
        assertEquals(
            "Codex isn't installed on Studio, so its runs can't start.",
            missingAgentNote("codex", "Studio")
        )
        assertEquals(
            "Codex isn't installed on your computer, so its runs can't start.",
            missingAgentNote("codex", null)
        )
        assertEquals(missing, missingAgentsFor(missing, listOf("here"), "here"))
        assertEquals(emptyList<String>(), missingAgentsFor(missing, listOf("server"), "here"))
    }

    @Test
    fun `a duplicate is named apart`() {
        assertEquals("Fix CI copy", automationCopyName("Fix CI", listOf("Fix CI")))
        assertEquals(
            "Fix CI copy 3",
            automationCopyName("Fix CI", listOf("Fix CI copy", "Fix CI copy 2"))
        )
    }
}
