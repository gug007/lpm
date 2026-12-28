package cx.lpm.mobile.feature.projects.copywork

import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.loadCopyScripts
import cx.lpm.mobile.core.data.projects.saveCopyScripts
import cx.lpm.mobile.core.model.CopyMergeOutcome
import cx.lpm.mobile.core.model.CopyScriptsDraft
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.navigation.ProjectKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.projects.demoSession
import cx.lpm.mobile.feature.projects.settle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class CopyWorkViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    @Test
    fun `a copy's setup is read until it's over, then it merges into its original`() = runTest {
        val t = demoSession()
        val projects = t.store<ProjectsStore>()
        val original = projects.state.value.project("storefront")!!
        projects.loadCopyScripts(original)
        t.settle()
        projects.saveCopyScripts(original, CopyScriptsDraft(setup = "make db"))
        t.settle()
        projects.duplicateProject(original, DuplicateOptions())
        t.settle(COPY_MS)
        val vm = CopyWorkViewModel(ProjectKey("storefront-2"), t.sessions)
        keepCollecting(vm.uiState)
        fun state() = vm.uiState.value

        assertTrue(state().canReadSetup)
        assertFalse(state().isOver)
        vm.readOutput()
        t.settle(SETUP_MS)
        assertTrue(state().output.startsWith("$ make db"))
        assertTrue(state().output.endsWith("Done."))
        assertTrue("it stays up for who reads it", state().isOver)
        vm.stopReading()

        assertEquals("storefront", state().originalLabel)
        assertTrue(state().hasOriginal)
        t.store<GitStore>().load("storefront-2")
        t.settle()
        assertTrue(state().mergeKey != null)
        vm.look()
        t.settle()
        assertEquals("Up to date", state().merge?.note)
        vm.merge()
        t.settle()
        assertTrue(state().outcome is CopyMergeOutcome.Merged)
        vm.outcomeRead()
        t.settle(0)
        assertNull(state().outcome)
    }

    @Test
    fun `a project that isn't a copy has nothing to merge`() = runTest {
        val t = demoSession()
        val vm = CopyWorkViewModel(ProjectKey("storefront"), t.sessions)
        keepCollecting(vm.uiState)
        t.store<GitStore>().load("storefront")
        t.settle()
        assertNull(vm.uiState.value.copy)
        assertNull(vm.uiState.value.mergeKey)
    }
}

private const val COPY_MS = 3_000L
private const val SETUP_MS = 16_000L
