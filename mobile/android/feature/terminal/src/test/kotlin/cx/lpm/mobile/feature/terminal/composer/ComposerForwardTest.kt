package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.outbox.KeptPromptsStore
import cx.lpm.mobile.core.data.outbox.PromptOutbox
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.OpenAgent
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.terminal.history.HistoryStore
import java.io.File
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

/** A message written in the chat of an agent at work, which Claude is asked to pass on. */
@OptIn(ExperimentalCoroutinesApi::class)
class ComposerForwardTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val submitted = mutableListOf<String>()
    private val folder = Files.createTempDirectory("composer").toFile()

    private inner class Setup(
        val socket: FakeSocket,
        val outbox: PromptOutbox,
        val vm: ComposerViewModel
    ) {
        val recorded get() = socket.sentOf("historyAdd").map { it.string("text") }
    }

    private fun TestScope.inAgentsChat(): Setup {
        val io = StandardTestDispatcher(testScheduler)
        val outbox = PromptOutbox(File(folder, "waiting.json")) { testScheduler.currentTime }
        val t = TestSession(
            this,
            stores = setOf(
                SessionStore.Factory {
                    ComposerSessions(it, FakeMedia(folder), io, "phone") {
                        testScheduler.currentTime
                    }
                },
                SessionStore.Factory(::HistoryStore),
                SessionStore.Factory(::ServiceLogsStore),
                SessionStore.Factory(::GitStore),
                SessionStore.Factory(::GitExtrasStore),
                SessionStore.Factory(::QueuedPromptsStore),
                SessionStore.Factory { KeptPromptsStore(it, outbox) },
                SessionStore.Factory(::LpmCommandsStore),
                SessionStore.Factory(::AgentDialogStore),
                SessionStore.Factory { AskAnswerStore() }
            )
        )
        val socket = t.connectReady(features = listOf("queuedPrompts"))
        t.store<TerminalsStore>().openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        val now = System.currentTimeMillis()
        socket.receive("""{"t":"projects","projects":[{"name":"storefront","running":true}]}""")
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[{"id":"t1",""" +
                """"tabKey":"k1","label":"Claude","project":"storefront","cli":"claude"}]}"""
        )
        socket.receive(
            """{"t":"status","project":"storefront","status":[{"key":"claude_code_t1",""" +
                """"value":"Running","timestamp":$now,"paneID":"t1","turnStart":$now}]}"""
        )
        val vm = ComposerViewModel(
            ComposerTarget("t1", "storefront", "Claude", SessionKey.Live),
            t.sessions,
            DictationStore(makeEngine = { FakeDictationEngine() })
        )
        backgroundScope.launch { vm.uiState.collect {} }
        vm.chatShown(true)
        t.store<ConversationStore>().openAgent("t1", OpenAgent("a1", "Find callers", true))
        testScheduler.runCurrent()
        return Setup(socket, outbox, vm)
    }

    private fun TestScope.type(vm: ComposerViewModel, text: String) {
        vm.input.setTextAndPlaceCursorAtEnd(text)
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
    }

    @Test
    fun `sent now it is passed on, and history keeps what was written`() = runTest {
        val s = inAgentsChat()
        type(s.vm, "Also tests")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(listOf(PASSED_ON), submitted)
        assertEquals(listOf("Also tests"), s.recorded)
    }

    @Test
    fun `Send when done passes it on too, once when sent again`() = runTest {
        val s = inAgentsChat()
        type(s.vm, "Also tests")
        assertTrue(s.vm.sendWhenDone())
        type(s.vm, PASSED_ON)
        assertTrue(s.vm.sendWhenDone())
        testScheduler.runCurrent()
        assertEquals(
            listOf(PASSED_ON, PASSED_ON),
            s.socket.sentOf("queuePrompt").map { it.string("text") }
        )
    }

    @Test
    fun `one kept while the Mac is away is passed on too`() = runTest {
        val s = inAgentsChat()
        s.socket.fail()
        testScheduler.runCurrent()
        type(s.vm, "Also tests")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(listOf(PASSED_ON), s.outbox.prompts.value.map { it.text })
    }

    private companion object {
        const val PASSED_ON =
            "Pass this message on to the \"Find callers\" agent with SendMessage, " +
                "word for word:\n\nAlso tests"
    }
}
