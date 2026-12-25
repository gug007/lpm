package cx.lpm.mobile.feature.projects.list

import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.SessionKey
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

class RemoveCopyViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    @Test
    fun `a copy named by another screen is looked through before it goes`() = runTest {
        val t = demoSession()
        val store = t.store<ProjectsStore>()
        store.duplicateProject(store.state.value.project("blog")!!, DuplicateOptions())
        t.settle(READ_MS)
        val copy = store.state.value.projects.single { it.parentName == "blog" }
        val vm = RemoveCopyViewModel(SessionKey.Live, t.sessions)
        keepCollecting(vm.checks)
        assertEquals(copy, vm.state.value.project(copy.name))

        vm.check(copy)
        t.settle(0)
        assertTrue(vm.checks.value.getValue(copy.name).checking)
        t.settle(READ_MS)
        assertFalse(vm.checks.value.getValue(copy.name).checking)

        vm.remove(copy)
        t.settle()
        assertNull(vm.state.value.project(copy.name))
    }
}

private const val READ_MS = 5_000L
