package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.numberLong
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.terminal.history.HistoryStore
import java.nio.file.Files
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ComposerQueueTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val submitted = mutableListOf<String>()

    @Test
    fun `Send goes into the turn, Send when done waits, and a refused one comes back`() = runTest {
        val media = FakeMedia(Files.createTempDirectory("composer").toFile())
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
                SessionStore.Factory { AskAnswerStore() }
            )
        )
        val socket = t.connectReady(features = listOf("queuedPrompts"))
        t.store<TerminalsStore>().openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        socket.receive("""{"t":"projects","projects":[{"name":"storefront","running":true}]}""")
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[""" +
                """{"id":"t1","tabKey":"k1","label":"Claude","project":"storefront","cli":"claude"}]}"""
        )
        val now = System.currentTimeMillis()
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
        testScheduler.runCurrent()
        assertTrue(vm.uiState.value.queue.canQueue)

        vm.input.setTextAndPlaceCursorAtEnd("Use the new endpoint")
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
        assertTrue(vm.send())
        testScheduler.runCurrent()
        assertEquals(listOf("Use the new endpoint"), submitted)
        assertTrue(socket.sentOf("queuePrompt").isEmpty())

        vm.input.setTextAndPlaceCursorAtEnd("Also bump the version")
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
        assertTrue(vm.sendWhenDone())
        testScheduler.runCurrent()
        assertEquals(listOf("Use the new endpoint"), submitted)
        val queued = socket.sentOf("queuePrompt").single()
        assertEquals(
            "t1" to "Also bump the version",
            queued.string("terminalId") to queued.string("text")
        )
        assertEquals("", vm.input.text.toString())

        socket.receive(
            """{"t":"queued","rev":1,"ok":true,"items":[{"id":"q1","project":"storefront",""" +
                """"tabKey":"k1","text":"Also bump the version","agent":"claude","at":1}]}"""
        )
        testScheduler.runCurrent()
        assertEquals(listOf("q1"), vm.uiState.value.queue.prompts.map { it.id })
        assertFalse(vm.uiState.value.queue.agentGone)

        socket.receive(
            """{"t":"queued","rev":2,"ok":true,"items":[{"id":"q1","project":"storefront",""" +
                """"tabKey":"k1","text":"Also bump the version","agent":"claude","at":7,""" +
                """"todo":"d1","draft":"h1"}]}"""
        )
        testScheduler.runCurrent()
        vm.editQueued(vm.uiState.value.queue.prompts.single())
        testScheduler.runCurrent()
        assertEquals("Also bump the version", vm.uiState.value.composer.text)
        assertTrue(vm.sendWhenDone())
        testScheduler.runCurrent()
        val again = socket.sentOf("queuePrompt").last()
        assertEquals("d1" to 7L, again.string("todo") to again.numberLong("at"))
        assertEquals("h1", again.string("draft"))

        socket.receive(
            """{"t":"queued","rev":3,"ok":true,"items":[{"id":"q2","project":"storefront",""" +
                """"tabKey":"k1","text":"Also bump the version","agent":"claude","at":7,""" +
                """"todo":"d1"}]}"""
        )
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[""" +
                """{"id":"t1","tabKey":"k1","label":"Claude","project":"storefront",""" +
                """"cli":"claude","agentEnded":true}]}"""
        )
        testScheduler.runCurrent()
        assertTrue(vm.uiState.value.queue.agentGone)

        socket.receive(
            """{"t":"queued","rev":4,"ok":false,"error":"Gone.","terminalId":"t1",""" +
                """"text":"Then open a PR","items":[]}"""
        )
        testScheduler.runCurrent()
        assertEquals("Then open a PR", vm.uiState.value.composer.text)
        assertEquals("Gone.", vm.uiState.value.queueError)
        assertFalse(vm.uiState.value.queue.prompts.isNotEmpty())
    }
}
