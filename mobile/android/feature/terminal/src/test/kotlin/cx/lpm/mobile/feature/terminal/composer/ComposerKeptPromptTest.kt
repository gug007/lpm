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
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.OpenAgent
import cx.lpm.mobile.core.model.SessionKey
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
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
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

    private fun TestScope.away(features: List<String> = emptyList(), list: String = ""): Setup {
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
        val socket = t.connectReady(features = features)
        if (list.isNotEmpty()) socket.receive(list)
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

    /** The link comes back with the terminal's screen, and then the Mac's [list] of projects. */
    private fun TestScope.back(
        s: Setup,
        features: String,
        list: String,
        dialog: String? = null
    ): FakeSocket {
        testScheduler.advanceTimeBy(2_000)
        testScheduler.runCurrent()
        val next = s.t.transport.last
        next.open()
        testScheduler.runCurrent()
        next.receive(
            """{"t":"ready","serverId":"srv-1","serverName":"Studio Mac","features":$features}"""
        )
        next.receive("""{"t":"seed","id":"t1","data":"screen"}""")
        testScheduler.advanceTimeBy(600)
        testScheduler.runCurrent()
        assertEquals("not before what the agent does is known", emptyList<String>(), submitted)
        dialog?.let(next::receive)
        next.receive(list)
        testScheduler.advanceTimeBy(5_000)
        testScheduler.runCurrent()
        return next
    }

    private fun agent(state: String) =
        """{"t":"projects","projects":[{"name":"storefront","running":true,"statusEntries":[""" +
            """{"key":"claude_code_t1","value":"$state","priority":30,""" +
            """"timestamp":1792089000123,"paneID":"t1"}]}]}"""

    @Test
    fun `it goes back in the field when the agent asks something by then`() = runTest {
        val s = away(listOf("agentDialog", "agentDialogInput"), agent("Running"))
        send(s, "Also update the readme")
        val socket = back(s, """["agentDialog","agentDialogInput"]""", agent("Waiting"))
        assertEquals("never the question's answer", emptyList<String>(), submitted)
        assertTrue(socket.sentOf("answerAgent").isEmpty())
        assertEquals("Also update the readme", s.vm.input.text.toString())
        assertEquals(AskAnswerProblem.Unanswered, s.vm.uiState.value.askProblem)
        assertTrue(s.waiting.isEmpty())
        assertTrue(s.outbox.prompts.value.isEmpty())
    }

    @Test
    fun `one for a subagent goes back in the field as it was written`() = runTest {
        val s = away(listOf("agentDialog", "agentDialogInput"), agent("Running"))
        s.vm.chatShown(true)
        s.t.store<ConversationStore>().openAgent("t1", OpenAgent("a1", "Find callers", true))
        testScheduler.runCurrent()
        send(s, "Also tests")
        assertEquals(
            ConversationAgentsTray.forwarded("Find callers", "Also tests"),
            s.outbox.prompts.value.single().text
        )
        back(s, """["agentDialog","agentDialogInput"]""", agent("Waiting"))
        assertEquals(emptyList<String>(), submitted)
        assertEquals("Also tests", s.vm.input.text.toString())
    }

    @Test
    fun `it still goes to an agent that asks beside its message box`() = runTest {
        val s = away(listOf("agentDialog", "agentDialogInput"), agent("Running"))
        send(s, "Also update the readme")
        back(
            s,
            """["agentDialog","agentDialogInput"]""",
            agent("Waiting"),
            """{"t":"agentDialog","project":"storefront","terminalId":"t1",""" +
                """"key":"claude_code_t1","ts":1792089000123,"dialog":{"id":"s-1",""" +
                """"aside":true,"question":"Allow example.org in the sandbox?","details":[],""" +
                """"options":[{"key":"1","label":"Allow","description":"","typed":false},""" +
                """{"key":"2","label":"Deny","description":"","typed":false}]}}"""
        )
        assertEquals(listOf("Also update the readme"), submitted)
        assertEquals("", s.vm.input.text.toString())
        assertNull(s.vm.uiState.value.askProblem)
    }

    @Test
    fun `it still goes to an agent that asks nothing`() = runTest {
        val s = away(listOf("agentDialog"), agent("Running"))
        send(s, "Also update the readme")
        back(s, """["agentDialog"]""", agent("Running"))
        assertEquals(listOf("Also update the readme"), submitted)
        assertEquals("", s.vm.input.text.toString())
    }

    @Test
    fun `one kept out of the terminal goes in a message box of its own`() = runTest {
        val s = away()
        s.vm.input.setTextAndPlaceCursorAtEnd("A draft")
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
        val sessions = s.t.store<ComposerSessions>()
        sessions.keep("t1", "storefront", "Fix the badge", asks = true)
        testScheduler.runCurrent()
        assertEquals("Fix the badge", s.vm.input.text.toString())
        assertEquals(
            listOf("A draft", "Fix the badge"),
            s.vm.uiState.value.composer.tabs.map { it.text }
        )
        assertEquals(AskAnswerProblem.Unanswered, s.vm.uiState.value.askProblem)
        assertTrue("said once", sessions.keptBack.value.isEmpty())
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
