package cx.lpm.mobile.feature.projects.remove

import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.projects.demoSession
import cx.lpm.mobile.feature.projects.settle
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class RemoveCopiesViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestSession.copy(options: DuplicateOptions = DuplicateOptions()): List<String> {
        val store = store<ProjectsStore>()
        store.duplicateProject(store.state.value.project("blog")!!, options)
        settle(READ_MS)
        return store.state.value.projects.filter { it.parentName == "blog" }.map { it.name }
    }

    private fun TestScope.asked(
        t: TestSession,
        names: List<String>,
        merged: Boolean = false
    ): RemoveCopiesViewModel {
        val vm = RemoveCopiesViewModel(SessionKey.Live, names, merged, t.sessions)
        keepCollecting(vm.uiState)
        return vm
    }

    @Test
    fun `a copy is looked through before it can go`() = runTest {
        val t = demoSession()
        val copy = t.copy().single()
        val vm = asked(t, listOf(copy))
        t.settle(0)
        assertTrue(vm.uiState.value.copies.single().checking)
        assertEquals("blog", vm.uiState.value.copies.single().original)
        assertFalse(vm.uiState.value.canRemove)
        t.settle(READ_MS)
        assertFalse(vm.uiState.value.copies.single().checking)
        assertTrue(vm.uiState.value.canRemove)

        vm.remove()
        t.settle()
        assertNull(t.store<ProjectsStore>().state.value.project(copy))
        assertEquals("the sheet keeps it", copy, vm.uiState.value.copies.single().project.name)
    }

    @Test
    fun `one of several can be left out`() = runTest {
        val t = demoSession()
        val copies = t.copy(DuplicateOptions(count = 2))
        val vm = asked(t, copies)
        t.settle(READ_MS)
        val projects = t.store<ProjectsStore>()
        vm.toggle(projects.state.value.project(copies[0])!!)
        t.settle(0)
        assertEquals(copies.drop(1), vm.uiState.value.ticked.map { it.project.name })
        vm.toggle(projects.state.value.project(copies[1])!!)
        t.settle(0)
        assertFalse(vm.uiState.value.canRemove)
        vm.toggle(projects.state.value.project(copies[1])!!)
        t.settle(0)
        vm.remove()
        t.settle()
        assertEquals(
            copies.take(1),
            projects.state.value.projects.map { it.name }
                .filter { it in copies }
        )
    }
}

private const val READ_MS = 5_000L
