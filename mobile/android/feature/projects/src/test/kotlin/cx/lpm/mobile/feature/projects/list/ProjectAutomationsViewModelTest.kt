package cx.lpm.mobile.feature.projects.list

import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.model.AutomationAtWork
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.projects.demoSession
import cx.lpm.mobile.feature.projects.settle
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** The automations at work under each project, against the demo Mac. */
class ProjectAutomationsViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun ProjectsViewModel.lines(project: String): List<AutomationAtWork> =
        uiState.value.rows.filterIsInstance<ProjectsListRow.ProjectEntry>()
            .single { it.project.name == project }.automations

    private fun TestSession.jobs() = store<AutomationsStore>()

    @Test
    fun `a question and a run sit under their project until they end`() = runTest {
        val t = demoSession()
        val vm = ProjectsViewModel(t.session, t.clock, t.device, t.feeds, t.tips, t.prefs)
        backgroundScope.launch { vm.uiState.collect() }
        t.jobs().load()
        t.settle()
        val asking = vm.lines("blog").single()
        assertEquals("Release notes", asking.name)
        assertEquals("Waiting for your answer", asking.stateLabel)
        assertTrue(vm.lines("storefront").isEmpty())

        t.jobs().run(t.jobs().state.value.jobs.single { it.id == "nightly-tests" })
        t.settle(500)
        val running = vm.lines("storefront").single()
        assertEquals("Running", running.stateLabel)
        assertTrue(running.running)

        vm.stopAutomation(running)
        t.settle()
        assertTrue(vm.lines("storefront").isEmpty())
    }
}
