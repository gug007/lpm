package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.conversation.ChatCommandsStore
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.ChatCommand
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.history.HistoryStore
import java.nio.file.Files
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** /rewind and /status sent while a Claude Code tab shows its chat open there, not in the terminal. */
@OptIn(ExperimentalCoroutinesApi::class)
class ComposerChatCommandsTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val submitted = mutableListOf<String>()

    private class Setup(val t: TestSession, val socket: FakeSocket, val vm: ComposerViewModel) {
        val asked: Map<String, ChatCommand> get() = t.store<ChatCommandsStore>().asked.value
    }

    private fun TestScope.setup(
        features: List<String> =
            listOf(LpmClient.REWIND_AGENT_FEATURE, LpmClient.AGENT_STATUS_FEATURE),
        cli: String = "claude",
        working: Boolean = false,
        inChat: Boolean = true
    ): Setup {
        val media = FakeMedia(Files.createTempDirectory("chat-commands").toFile())
        val io = StandardTestDispatcher(testScheduler)
        val t = TestSession(
            this,
            stores = setOf(
                SessionStore.Factory {
                    ComposerSessions(it, media, io, "phone") { testScheduler.currentTime }
                },
                SessionStore.Factory(::HistoryStore),
                SessionStore.Factory(::ServiceLogsStore),
                SessionStore.Factory(::GitStore),
                SessionStore.Factory(::GitExtrasStore),
                SessionStore.Factory(::QueuedPromptsStore),
                SessionStore.Factory(::LpmCommandsStore),
                SessionStore.Factory(::AgentDialogStore),
                SessionStore.Factory(::ChatCommandsStore),
                SessionStore.Factory { AskAnswerStore() }
            )
        )
        val socket = t.connectReady(features = features)
        t.store<TerminalsStore>().openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        socket.receive("""{"t":"projects","projects":[{"name":"storefront","running":true}]}""")
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[""" +
                """{"id":"t1","label":"Claude","project":"storefront","cli":"$cli"}]}"""
        )
        if (working) {
            val now = System.currentTimeMillis()
            socket.receive(
                """{"t":"status","project":"storefront","status":[{"key":"claude_code_t1",""" +
                    """"value":"Running","timestamp":$now,"paneID":"t1","turnStart":$now}]}"""
            )
        }
        val vm = ComposerViewModel(
            ComposerTarget("t1", "storefront", "Claude", SessionKey.Live),
            t.sessions,
            DictationStore(makeEngine = { FakeDictationEngine() })
        )
        backgroundScope.launch { vm.uiState.collect {} }
        vm.chatShown(inChat)
        testScheduler.runCurrent()
        return Setup(t, socket, vm)
    }

    private fun TestScope.send(s: Setup, text: String): Boolean {
        s.vm.input.setTextAndPlaceCursorAtEnd(text)
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
        return s.vm.send().also { testScheduler.runCurrent() }
    }

    @Test
    fun `status and rewind open in the chat instead of Claude's panels`() = runTest {
        val s = setup()
        assertTrue(send(s, "/status"))
        assertEquals(mapOf("t1" to ChatCommand.Status), s.asked)
        assertEquals("", s.vm.input.text.toString())
        s.t.store<ChatCommandsStore>().take("t1")
        assertTrue(send(s, " /rewind "))
        assertEquals(mapOf("t1" to ChatCommand.Rewind), s.asked)
        assertTrue(submitted.isEmpty())
    }

    @Test
    fun `a rewind waits for Claude's turn to end and keeps the text`() = runTest {
        val s = setup(working = true)
        assertFalse(send(s, "/rewind"))
        assertEquals(R.string.composer_rewind_working, s.vm.uiState.value.sendWarning)
        assertEquals("/rewind", s.vm.input.text.toString())
        assertTrue(s.asked.isEmpty())
        assertTrue(send(s, "/status"))
        assertEquals(mapOf("t1" to ChatCommand.Status), s.asked)
    }

    @Test
    fun `the terminal, another agent or an older Mac gets them as typed`() = runTest {
        for (s in listOf(
            setup(inChat = false),
            setup(cli = "codex"),
            setup(features = emptyList())
        )) {
            submitted.clear()
            assertTrue(send(s, "/status"))
            assertTrue(s.asked.isEmpty())
            assertEquals(listOf("/status"), submitted)
        }
    }
}
