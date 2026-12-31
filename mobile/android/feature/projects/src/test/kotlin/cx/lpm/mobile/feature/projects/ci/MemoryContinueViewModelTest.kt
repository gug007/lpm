package cx.lpm.mobile.feature.projects.ci

import cx.lpm.mobile.core.data.actions.ActionMemory
import cx.lpm.mobile.core.data.actions.ActionsStore
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.projects.newtab.NewTabPickMemory
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class MemoryContinueViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val agents =
        """{"t":"agentOptions","agents":[{"id":"claude","label":"Claude Code","models":[]},""" +
            """{"id":"codex","label":"Codex","models":[]}]}"""

    private fun TestScope.connected(launches: Boolean = true): Pair<TestSession, FakeSocket> {
        val t = TestSession(
            this,
            setOf(SessionStore.Factory(::AgentLaunchStore), SessionStore.Factory(::ActionsStore))
        )
        val socket = t.connectReady(
            features = if (launches) listOf(LpmClient.AGENT_LAUNCH_FEATURE) else emptyList()
        )
        socket.receive("""{"t":"projects","projects":[{"name":"storefront","running":true}]}""")
        socket.receive("""{"t":"terminals","project":"storefront","terminals":[]}""")
        testScheduler.runCurrent()
        return t to socket
    }

    private fun TestScope.viewModel(t: TestSession): MemoryContinueViewModel {
        val vm = MemoryContinueViewModel(
            "storefront",
            SessionKey.Live,
            t.sessions,
            ActionMemory(t.prefs),
            MemoryContinuePicks(t.prefs),
            NewTabPickMemory(t.prefs)
        )
        keepCollecting(vm.uiState)
        testScheduler.runCurrent()
        return vm
    }

    @Test
    fun `it opens a new tab with the prompt and leads with that agent from then on`() = runTest {
        val (t, socket) = connected()
        val vm = viewModel(t)
        assertTrue(vm.uiState.value.offered)
        assertEquals(null, vm.uiState.value.options)
        vm.loadAgents()
        socket.receive(agents)
        testScheduler.runCurrent()
        assertEquals("claude", vm.uiState.value.lead?.agent)

        val codex = vm.uiState.value.options!!.first { it.agent == "codex" }
        assertTrue(vm.start(codex, "go on from it") {})
        testScheduler.runCurrent()
        val sent = socket.sentOf("newTerminal").single()
        assertEquals(JsonPrimitive("codex"), sent["agent"])
        assertEquals(JsonPrimitive("go on from it"), sent["prompt"])
        assertTrue(vm.uiState.value.starting)
        assertEquals("codex", vm.uiState.value.lead?.agent)
        assertEquals(
            """{"storefront":"codex\n${codex.id}"}""",
            t.prefs.string(PreferenceKeys.MEMORY_CONTINUE_LAST_USED)
        )
    }

    @Test
    fun `a Mac too old to start agents isn't offered it`() = runTest {
        val (t, socket) = connected(launches = false)
        val vm = viewModel(t)
        vm.loadAgents()
        assertFalse(vm.uiState.value.offered)
        assertTrue(socket.sentOf("agentOptions").isEmpty())
    }
}
