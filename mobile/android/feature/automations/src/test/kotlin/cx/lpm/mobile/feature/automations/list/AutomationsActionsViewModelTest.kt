package cx.lpm.mobile.feature.automations.list

import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.automations.create
import cx.lpm.mobile.core.navigation.AutomationsKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.automations.demoSession
import cx.lpm.mobile.feature.automations.settle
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

/** Pause all, a row's Remove and the notice for a new automation, against the demo Mac. */
class AutomationsActionsViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestScope.list(t: TestSession, project: String? = null): AutomationsViewModel {
        val vm = AutomationsViewModel(AutomationsKey(project), t.sessions, t.clock)
        keepCollecting(vm.uiState)
        vm.load()
        t.settle()
        return vm
    }

    private val AutomationsViewModel.listed: List<AutomationRowUi>
        get() = uiState.value.run { pressing + unread + read }

    private fun AutomationsViewModel.nightly() = listed.single { it.job.id == "nightly-tests" }

    @Test
    fun `Pause all holds every automation until they are resumed`() = runTest {
        val t = demoSession()
        val vm = list(t)
        assertTrue(vm.uiState.value.pausable)
        vm.pauseAll(null)
        assertTrue(vm.uiState.value.pausing)
        t.settle()
        val paused = vm.uiState.value
        assertEquals("", paused.pausedUntil)
        assertFalse(paused.pausable)
        assertFalse(paused.pausing)
        assertTrue(vm.nightly().status.endsWith(" · Paused"))

        vm.resumeAll()
        t.settle()
        assertNull(vm.uiState.value.pausedUntil)
        assertTrue(vm.uiState.value.pausable)
    }

    @Test
    fun `a pause with an end says when, and a project's page leaves it to the list`() = runTest {
        val t = demoSession()
        val vm = list(t)
        vm.pauseAll(t.clock.instant().epochSecond + 3_600)
        t.settle()
        assertTrue(vm.uiState.value.pausedUntil!!.startsWith("until "))
        val own = list(t, project = "storefront").uiState.value
        assertNull(own.pausedUntil)
        assertFalse(own.pausable)
    }

    @Test
    fun `Remove takes the automation off the list`() = runTest {
        val t = demoSession()
        val vm = list(t)
        vm.remove(vm.nightly().job, copies = false)
        t.settle()
        assertTrue(vm.listed.none { it.job.id == "nightly-tests" })
        assertNull(vm.uiState.value.error)
    }

    @Test
    fun `a new automation says its first run and runs from the notice`() = runTest {
        val t = demoSession()
        val vm = list(t)
        val body = """{"label":"Docs","schedule":{"at":"03:00"},"projects":["storefront"],""" +
            """"run":{"cmd":"make docs"}}"""
        t.store<AutomationsStore>().create("docs", Json.parseToJsonElement(body).jsonObject)
        t.settle()
        val created = vm.uiState.value.created!!
        assertEquals("Docs", created.name)
        assertTrue(created.canRun)
        assertTrue(created.text, created.text.startsWith("Created. First run to"))

        vm.runCreated()
        t.settle(500)
        assertNull(vm.uiState.value.created)
        assertTrue(vm.listed.single { it.job.id == "docs" }.job.running)
    }
}
