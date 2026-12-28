package cx.lpm.mobile.feature.terminal

import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.tellwhen.TellWhenStore
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.terminal.composer.ComposerSessions
import cx.lpm.mobile.feature.terminal.composer.FakeMedia
import java.nio.file.Files
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** What a tab's agent asks while the terminal itself is on screen, with no chat over it. */
@OptIn(ExperimentalCoroutinesApi::class)
class TerminalAskTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestScope.session(): TestSession {
        val media = FakeMedia(Files.createTempDirectory("ask").toFile())
        val io = StandardTestDispatcher(testScheduler)
        return TestSession(
            this,
            stores = setOf(
                SessionStore.Factory(::GitStore),
                SessionStore.Factory(::TellWhenStore),
                SessionStore.Factory(::AgentDialogStore),
                SessionStore.Factory {
                    ComposerSessions(it, media, io, "phone") { testScheduler.currentTime }
                }
            )
        )
    }

    private fun FakeSocket.agent(state: String) = receive(
        """{"t":"projects","projects":[{"name":"storefront","running":true,"statusEntries":[""" +
            """{"key":"claude_code_t1","value":"$state","priority":30,""" +
            """"timestamp":1792089000123,"paneID":"t1"}]}]}"""
    )

    private fun TestScope.viewModel(t: TestSession, socket: FakeSocket): TerminalViewModel {
        socket.agent("Running")
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[""" +
                """{"id":"t1","label":"Claude","project":"storefront","cli":"claude"}]}"""
        )
        val vm = TerminalViewModel(TerminalKey("storefront", "t1"), t.sessions, t.prefs, t.clock)
        backgroundScope.launch { vm.uiState.collect {} }
        testScheduler.runCurrent()
        return vm
    }

    @Test
    fun `a message the question would have taken goes back in the message box`() = runTest {
        val t = session()
        val vm = viewModel(t, t.connectReady())
        vm.promptHeld("Also update the readme\n", "ask")
        testScheduler.runCurrent()
        val sessions = t.store<ComposerSessions>()
        val box = sessions.store("t1", "storefront", "Claude")
        assertEquals("Also update the readme", box.current.text.trim())
        assertEquals("and says why", mapOf("t1" to true), sessions.keptBack.value)
    }

    @Test
    fun `the question is read while the terminal shows, and only while one waits`() = runTest {
        val t = session()
        val socket = t.connectReady(features = listOf("agentDialog"))
        val vm = viewModel(t, socket)
        val following = launch { vm.followAsk() }
        testScheduler.runCurrent()
        assertTrue(socket.sentOf("agentDialog").isEmpty())
        socket.agent("Waiting")
        testScheduler.runCurrent()
        assertEquals("t1", socket.sentOf("agentDialog").single().string("terminalId"))
        socket.agent("Running")
        testScheduler.advanceTimeBy(60_000)
        testScheduler.runCurrent()
        val asked = socket.sentOf("agentDialog").size
        testScheduler.advanceTimeBy(60_000)
        testScheduler.runCurrent()
        assertEquals("nothing more once it goes on", asked, socket.sentOf("agentDialog").size)
        following.cancel()
    }
}
