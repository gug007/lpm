package cx.lpm.mobile.feature.automations.editor

import cx.lpm.mobile.core.model.Project
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** What the automation editor holds Save for, and which agent "Default" names. */
class JobRunRulesTest {
    private val readOnly = JobEditorDraft(label = "Triage", prompt = "Look.", readOnly = true)

    private fun runs(action: String, vararg targets: String = arrayOf("web")) = JobEditorDraft(
        label = "Deploy",
        runMode = RunMode.Action,
        action = action,
        targets = targets.toList()
    )

    private fun project(extra: String = ""): Project = Project.parse(
        Json.parseToJsonElement(
            """{"name":"web","actions":[{"name":"deploy"},{"name":"test","cmd":"make test",""" +
                """"children":[{"name":"test:unit"}]}]$extra}"""
        ) as JsonObject
    )

    @Test
    fun `read only is held back from OpenCode, picked or as the default`() {
        val claude = JobRunFacts(defaultAgent = "claude")
        val opencode = JobRunFacts(defaultAgent = "opencode")
        val refused = "OpenCode can't run read only."
        assertEquals(refused, readOnly.copy(agent = "opencode").validationError(claude))
        assertEquals(refused, readOnly.validationError(opencode))
        assertNull(readOnly.copy(agent = "codex").validationError(opencode))
        assertNull(readOnly.copy(readOnly = false).validationError(opencode))
    }

    @Test
    fun `an older Mac's default isn't judged`() {
        assertNull(readOnly.validationError())
        assertNotNull(readOnly.copy(agent = "opencode").validationError())
    }

    @Test
    fun `an action its project doesn't have holds Save`() {
        val facts = JobRunFacts(actions = knownActions(project()))
        assertNull(runs("deploy").validationError(facts))
        // A split button runs its own command.
        assertNull(runs("test").validationError(facts))
        assertNull(runs("test:unit").validationError(facts))
        assertEquals("Choose an action to run.", runs("").validationError(facts))
        assertEquals("Choose an action to run.", runs("deploy-preview").validationError(facts))
        assertEquals("deploy-preview", runs("deploy-preview").missingAction(facts.actions))
    }

    @Test
    fun `an action isn't called missing while the actions can't be read`() {
        listOf(
            null,
            project(""","configError":"line 3""""),
            project(""","repoConfigError":{"error":"line 3","actions":false}""")
        ).forEach {
            assertNull(knownActions(it))
            val facts = JobRunFacts(actions = knownActions(it))
            assertNull(runs("deploy-preview").validationError(facts))
        }
        val services = project(""","repoConfigError":{"error":"line 3","actions":true}""")
        assertNotNull(knownActions(services))
    }

    @Test
    fun `an action set for several projects stays until it changes`() {
        val saved = runs("deploy", "web", "api")
        assertTrue(saved.keepsSharedAction(saved, everyProject = false))
        assertFalse(runs("test", "web", "api").keepsSharedAction(saved, everyProject = false))
        assertFalse(runs("deploy", "web", "docs").keepsSharedAction(saved, everyProject = false))
        val standalone = runs("deploy", *emptyArray())
        assertFalse(standalone.keepsSharedAction(standalone, everyProject = false))
        assertTrue(standalone.keepsSharedAction(standalone, everyProject = true))
    }

    @Test
    fun `the default agent is known only where the paired Mac runs it`() {
        fun agent(vararg machines: String) = defaultAgentFor("codex", machines.toList(), "here")
        assertEquals("codex", agent())
        assertEquals("codex", agent("here", "any"))
        assertNull(agent("studio"))
        assertNull(agent("here", "studio"))
        assertEquals("Codex", agentLabel("codex"))
    }

    @Test
    fun `a long project list is searched by every word`() {
        val projects = listOf("Docs site", "docs-api", "saas-app").map { EditorChoice(it, it) }
        assertEquals(listOf("Docs site"), matchingProjects(projects, "DOCS si").map { it.name })
        assertEquals(3, matchingProjects(projects, " ").size)
    }
}
