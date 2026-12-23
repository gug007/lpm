package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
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
import cx.lpm.mobile.core.model.SessionKey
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
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Prompts sent to an agent while its Mac is away. iOS's PromptOutboxTests. */
@OptIn(ExperimentalCoroutinesApi::class)
class ComposerKeptPromptTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val submitted = mutableListOf<String>()
    private val folder = Files.createTempDirectory("composer").toFile()

    private inner class Setup(
        val t: TestSession,
        val outbox: PromptOutbox,
        val vm: ComposerViewModel
    ) {
        val waiting get() = vm.uiState.value.composer.waiting
    }

    private fun TestScope.away(): Setup {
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
        val socket = t.connectReady()
        t.store<TerminalsStore>().openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[{"id":"t1",""" +
                """"tabKey":"k1","label":"Claude","project":"storefront","cli":"claude"}]}"""
        )
        val vm = ComposerViewModel(
            ComposerTarget("t1", "storefront", "Claude", SessionKey.Live),
            t.sessions,
            DictationStore(makeEngine = { FakeDictationEngine() })
        )
        backgroundScope.launch { vm.uiState.collect {} }
        testScheduler.runCurrent()
        socket.fail()
        testScheduler.runCurrent()
        return Setup(t, outbox, vm)
    }

    private fun TestScope.send(s: Setup, text: String) {
        s.vm.input.setTextAndPlaceCursorAtEnd(text)
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
    }

    @Test
    fun `an agent's prompt is kept past two minutes, a shell command isn't`() = runTest {
        val s = away()
        send(s, "Fix the login")
        send(s, "!npm test")
        assertEquals(listOf("Fix the login"), s.outbox.prompts.value.map { it.text })
        assertEquals(listOf(true, false), s.waiting.map { it.kept })
        testScheduler.advanceTimeBy(120_001)
        testScheduler.runCurrent()
        assertEquals(listOf(false, true), s.waiting.map { it.expired })
    }

    @Test
    fun `it goes in once the screen comes back, and only once`() = runTest {
        val s = away()
        send(s, "Fix the login")
        testScheduler.advanceTimeBy(2_000)
        testScheduler.runCurrent()
        val next = s.t.transport.last
        next.open()
        testScheduler.runCurrent()
        next.receive("""{"t":"ready","serverId":"srv-1","serverName":"Studio Mac"}""")
        next.receive("""{"t":"seed","id":"t1","data":"screen"}""")
        testScheduler.advanceTimeBy(600)
        testScheduler.runCurrent()
        assertEquals(listOf("Fix the login"), submitted)
        assertTrue(s.waiting.isEmpty())
        assertTrue(s.outbox.prompts.value.isEmpty())
    }

    @Test
    fun `Cancel takes it back into the field`() = runTest {
        val s = away()
        send(s, "Fix the login")
        s.vm.editWaiting(s.waiting.single().id)
        testScheduler.runCurrent()
        assertEquals("Fix the login", s.vm.input.text.toString())
        assertTrue(s.outbox.prompts.value.isEmpty())
        assertFalse(s.waiting.any())
    }
}
