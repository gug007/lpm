package cx.lpm.mobile.feature.automations.editor

import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.model.CommandScope
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.automations.demoSession
import cx.lpm.mobile.feature.automations.job
import cx.lpm.mobile.feature.automations.settle
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class AutomationEditorViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val clock = Clock.fixed(Instant.parse("2026-12-25T06:00:00Z"), ZoneOffset.UTC)

    private fun TestScope.editor(t: TestSession, target: AutomationEditorTarget) =
        AutomationEditorViewModel(target, SessionKey.Live, t.sessions, clock).also {
            keepCollecting(it.uiState)
            t.settle()
        }

    private fun TestSession.nightly() =
        store<AutomationsStore>().state.value.jobs.single { it.id == "nightly-tests" }

    @Test
    fun `a changed form asks before it closes, one put back as it was doesn't`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Edit(t.nightly()))
        assertFalse(vm.uiState.value.unsaved)
        vm.edit { it.copy(cmd = "npm run test:ci") }
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.unsaved)
        vm.edit { it.copy(cmd = "npm test") }
        t.scheduler.runCurrent()
        assertFalse(vm.uiState.value.unsaved)
    }

    @Test
    fun `a prompt can start with its project's skills, or the global ones for none`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Create("storefront"))
        val own = vm.uiState.value.skills
        assertTrue(own.any { it.scope == CommandScope.Project })
        assertTrue(own.any { it.scope == CommandScope.Global })
        vm.edit { it.copy(targets = emptyList()) }
        t.settle()
        val global = vm.uiState.value.skills
        assertTrue(global.isNotEmpty() && global.all { it.scope == CommandScope.Global })
    }

    @Test
    fun `editing seeds the form from the job's body and saves it back`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Edit(t.nightly()))
        val state = vm.uiState.value
        assertFalse(state.loading)
        assertTrue(state.editing)
        assertEquals("Nightly tests", state.draft.label)
        assertEquals("🌙", state.draft.emoji)
        assertEquals(RunMode.Cmd, state.draft.runMode)
        assertEquals("npm test", state.draft.cmd)
        assertEquals("03:00", state.draft.time)
        assertFalse(state.scopeEditable)
        assertEquals("storefront", state.scopeLabel)
        assertTrue(state.deletable)
        assertFalse(state.global)

        vm.edit { it.copy(cmd = "npm run test:ci") }
        vm.save()
        assertTrue(vm.uiState.value.saving)
        t.settle()
        assertTrue(vm.uiState.value.done)

        val store = t.store<AutomationsStore>()
        store.loadJobConfig("storefront", "nightly-tests", "project")
        t.settle()
        val body = store.state.value.jobConfigBody!!
        assertEquals("npm run test:ci", body.obj("run")?.string("cmd"))
        assertEquals("03:00", body.obj("schedule")?.string("at"))
        assertNull(body["projects"])
    }

    @Test
    fun `a new job saves once it has a name and a prompt, under a fresh id`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Create())
        assertFalse(vm.uiState.value.loading)
        assertFalse(vm.uiState.value.canSave)
        assertTrue(vm.uiState.value.scopeEditable)
        assertTrue(vm.uiState.value.projects.any { it.name == "storefront" })

        vm.edit { it.copy(label = "Docs check") }
        t.scheduler.runCurrent()
        assertFalse(vm.uiState.value.canSave)
        vm.edit { it.copy(prompt = "Update the docs", agent = "claude", effort = "max") }
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.canSave)
        vm.edit { it.copy(agent = "gemini") }
        t.scheduler.runCurrent()
        assertEquals("", vm.uiState.value.draft.effort)

        vm.save()
        t.settle()
        assertTrue(vm.uiState.value.done)
        val saved = t.store<AutomationsStore>().state.value.jobs.single { it.id == "docs-check" }
        assertEquals("Docs check", saved.label)
        assertEquals("prompt", saved.runKind)
    }

    @Test
    fun `a new job is offered to run right away`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Create())
        vm.edit { it.copy(label = "Docs check", prompt = "Update the docs") }
        t.scheduler.runCurrent()
        vm.save()
        t.settle()
        assertEquals("docs-check", t.store<AutomationsStore>().state.value.created?.id)
    }

    @Test
    fun `a duplicate opens with every setting under a name of its own, as a shared one`() =
        runTest {
            val t = demoSession()
            val vm = editor(t, AutomationEditorTarget.Duplicate(t.nightly()))
            val state = vm.uiState.value
            assertFalse(state.editing)
            assertFalse(state.deletable)
            assertFalse(state.unsaved)
            assertTrue(state.scopeEditable)
            assertTrue(state.canSave)
            assertEquals("Nightly tests copy", state.draft.label)
            assertEquals("npm test", state.draft.cmd)
            assertEquals(listOf("storefront"), state.draft.targets)

            vm.edit { it.withEveryProject(true) }
            t.scheduler.runCurrent()
            vm.save()
            t.settle()
            assertTrue(vm.uiState.value.done)
            val jobs = t.store<AutomationsStore>().state.value.jobs
            val copy = jobs.single { it.id == "nightly-tests-copy" }
            assertEquals("global", copy.source)
            assertTrue(copy.runTargets.size > 1)
            assertTrue(jobs.any { it.id == "nightly-tests" })
        }

    @Test
    fun `certain days with none picked can't be saved yet`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Edit(t.nightly()))
        vm.edit { it.withRepeat(RepeatChoice.Days) }
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.draft.missesDays)
        assertFalse(vm.uiState.value.canSave)
        vm.edit { it.toggleDay("mon") }
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.canSave)
    }

    @Test
    fun `an action's project takes the place of every project`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Create())
        vm.edit { it.withEveryProject(true) }
        t.scheduler.runCurrent()
        assertNull(vm.uiState.value.everyProjectProblem)
        vm.edit { it.copy(runMode = RunMode.Action).withOnlyTarget("storefront") }
        t.scheduler.runCurrent()
        assertEquals("An action belongs to one project", vm.uiState.value.everyProjectProblem)
        assertEquals("storefront", vm.uiState.value.action.project)
    }

    @Test
    fun `a job started from a project runs there, and can run one of its actions`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Create(project = "storefront"))
        val state = vm.uiState.value
        assertEquals(listOf("storefront"), state.draft.targets)
        val choices = state.action.choices!!
        assertTrue(choices.isNotEmpty())
        vm.edit { it.copy(label = "Deploy", runMode = RunMode.Action) }
        t.scheduler.runCurrent()
        assertFalse(vm.uiState.value.canSave)
        vm.edit { it.copy(action = choices.first().name) }
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.canSave)
    }

    @Test
    fun `an action can come before its project, and doesn't follow it to another`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Create())
        vm.edit { it.copy(label = "Deploy", runMode = RunMode.Action) }
        t.scheduler.runCurrent()
        assertNull(vm.uiState.value.action.project)

        vm.edit { it.copy(targets = listOf("storefront")) }
        t.scheduler.runCurrent()
        val storefront = vm.uiState.value.action.choices!!.map { it.name }
        val others = t.store<ProjectsStore>().state.value.projects.filterNot { it.isRemote }
        val (other, action) = others.firstNotNullOf { p ->
            storefront.firstOrNull { findAction(it, p.actions) == null }?.let { p to it }
        }
        vm.edit { it.copy(action = action) }
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.canSave)

        vm.edit { it.copy(targets = listOf(other.name)) }
        t.scheduler.runCurrent()
        assertEquals(action, vm.uiState.value.action.missing)
        assertFalse(vm.uiState.value.action.ranIt)
        assertFalse(vm.uiState.value.canSave)
    }

    @Test
    fun `an automation whose action is gone opens and can be put right`() = runTest {
        val t = demoSession()
        val store = t.store<AutomationsStore>()
        store.saveJob("preview", "global", "", body("""{"action":"deploy-preview"}"""))
        t.settle()
        val vm = editor(t, AutomationEditorTarget.Edit(savedJob("preview")))
        assertEquals("deploy-preview", vm.uiState.value.action.missing)
        assertTrue(vm.uiState.value.action.ranIt)
        assertFalse(vm.uiState.value.canSave)
        vm.edit { it.copy(action = vm.uiState.value.action.choices!!.first().name) }
        t.scheduler.runCurrent()
        assertNull(vm.uiState.value.action.missing)
        assertTrue(vm.uiState.value.canSave)
    }

    @Test
    fun `a read-only OpenCode automation opens and can be put right`() = runTest {
        val t = demoSession()
        val store = t.store<AutomationsStore>()
        store.saveJob(
            "triage",
            "global",
            "",
            body("""{"prompt":"Look.","agent":"opencode","access":"read"}""")
        )
        t.settle()
        val vm = editor(t, AutomationEditorTarget.Edit(savedJob("triage")))
        assertEquals("claude", vm.uiState.value.defaultAgent)
        assertEquals("opencode", vm.uiState.value.ignoresReadOnly)
        assertFalse(vm.uiState.value.canSave)
        vm.edit { it.copy(readOnly = false) }
        t.scheduler.runCurrent()
        assertNull(vm.uiState.value.ignoresReadOnly)
        assertTrue(vm.uiState.value.canSave)
    }

    private fun savedJob(id: String) = job(""""id":"$id","source":"global","project":""""")

    private fun body(run: String) = Json.parseToJsonElement(
        """{"label":"Saved","schedule":{"at":"09:00"},"projects":["storefront"],"run":$run}"""
    ).jsonObject

    @Test
    fun `deleting removes the job`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Edit(t.nightly()))
        vm.delete(deleteCopies = false)
        t.settle()
        assertTrue(vm.uiState.value.done)
        assertTrue(t.store<AutomationsStore>().state.value.jobs.none { it.id == "nightly-tests" })
    }

    @Test
    fun `a job the Mac can't read stops loading and says why`() = runTest {
        val t = demoSession()
        val vm = editor(t, AutomationEditorTarget.Edit(job(""""id":"gone"""")))
        assertFalse(vm.uiState.value.loading)
        assertEquals("Couldn't load the automation.", vm.uiState.value.configError)
        vm.dismissConfigError()
        assertNull(vm.uiState.value.configError)
    }
}
