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
import cx.lpm.mobile.core.model.amendBox
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.refuses
import cx.lpm.mobile.core.model.string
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
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/**
 * A message sent while the agent's question waits, and words with a permission prompt's
 * yes or no (PROTOCOL.md, Answering in words; the desktop's TerminalComposer send).
 */
@OptIn(ExperimentalCoroutinesApi::class)
class ComposerAskRoutingTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val target = ComposerTarget("t1", "storefront", "Claude", SessionKey.Live)
    private val dictation = DictationStore(makeEngine = { FakeDictationEngine() })
    private val submitted = mutableListOf<String>()

    private class Setup(val t: TestSession, val socket: FakeSocket, val vm: ComposerViewModel) {
        val dialogs: AgentDialogStore get() = t.store()

        fun answers(): List<JsonObject> = socket.sentOf("answerAgent")
    }

    private fun TestScope.setup(features: List<String> = AMEND): Setup {
        val media = FakeMedia(Files.createTempDirectory("route").toFile())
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
        val mac = t.savedMac()
        val socket = t.connectReady(mac, features = features)
        t.session.learnIdentity(mac.localId, mac.serverId, mac.name, "macos")
        socket.waits()
        t.store<TerminalsStore>().openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[""" +
                """{"id":"t1","label":"Claude","project":"storefront","cli":"claude"}]}"""
        )
        socket.receive(
            """{"t":"slash","id":"t1","commands":[{"name":"explain","description":"",""" +
                """"argumentHint":"","source":"lpm","folder":null,"scope":"global"},""" +
                """{"name":"explaincast","source":"user"}]}"""
        )
        val vm = ComposerViewModel(target, t.sessions, dictation)
        backgroundScope.launch { vm.uiState.collect {} }
        vm.composerShown(true)
        testScheduler.runCurrent()
        return Setup(t, socket, vm)
    }

    private fun FakeSocket.waits(state: String = "Waiting") = receive(
        """{"t":"projects","projects":[{"name":"storefront","running":true,"statusEntries":[""" +
            """{"key":"$KEY","value":"$state","priority":30,"timestamp":$WAITING_TS,""" +
            """"paneID":"t1"}]}]}"""
    )

    private fun FakeSocket.dialog(id: String, options: String, ts: Long = WAITING_TS) = receive(
        """{"t":"agentDialog","project":"storefront","terminalId":"t1","key":"$KEY","ts":$ts,""" +
            """"dialog":{"id":"$id","question":"Ready to code?","details":[],"options":[""" +
            options + "]}}"
    )

    private fun FakeSocket.plan(highlight: String = "1", ts: Long = WAITING_TS) = dialog(
        "d-1",
        """{"key":"1","label":"Yes, and use auto mode","description":"","typed":false,""" +
            """"selected":${highlight == "1"}},""" +
            """{"key":"2","label":"Tell Claude what to change","description":"","typed":true,""" +
            """"input":true,"text":"","approves":true,"selected":${highlight == "2"}},""" +
            """{"key":"3","label":"Type something.","description":"","typed":true,""" +
            """"input":true,"text":"","selected":${highlight == "3"}}""",
        ts
    )

    private fun FakeSocket.prompt(id: String = "p-1", amends: Boolean = true) = dialog(
        id,
        """{"key":"1","label":"Yes","description":"","typed":false,"selected":true,""" +
            """"amends":$amends},""" +
            """{"key":"2","label":"No","description":"","typed":false,"amends":$amends}"""
    )

    private fun TestScope.type(vm: ComposerViewModel, text: String) {
        vm.input.setTextAndPlaceCursorAtEnd(text)
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
    }

    private fun TestScope.macTakes(s: Setup) {
        val reqId = s.answers().last().string("reqId")
        s.socket.receive("""{"t":"answerAgent","ok":true,"reqId":"$reqId"}""")
        testScheduler.runCurrent()
    }

    @Test
    fun `a message sent while a plan waits answers its first box, never the highlighted yes`() =
        runTest {
            val s = setup()
            s.socket.plan()
            testScheduler.runCurrent()
            type(s.vm, "Keep the tests")
            assertTrue(s.vm.send())
            testScheduler.runCurrent()

            val frame = s.answers().single()
            assertEquals("input", frame.string("action"))
            assertEquals("2", frame.string("option"))
            assertEquals("d-1", frame.string("dialog"))
            assertEquals("Keep the tests", frame.string("text"))
            assertNull("feedback, not a yes", frame.bool("approve"))
            assertEquals("not pasted as a prompt", emptyList<String>(), submitted)
            assertEquals("2", s.vm.uiState.value.ask?.target?.option?.key)

            macTakes(s)
            assertEquals("", s.vm.input.text.toString())
            assertEquals("Keep the tests", s.socket.sentOf("historyAdd").single().string("text"))
            assertNull(s.vm.uiState.value.ask)
            assertEquals(emptyList<String>(), submitted)
        }

    @Test
    fun `the highlighted box takes the message`() = runTest {
        val s = setup()
        s.socket.plan(highlight = "3")
        testScheduler.runCurrent()
        type(s.vm, "Use the green one")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals("3", s.answers().single().string("option"))
    }

    @Test
    fun `a question with no box keeps the message and says to answer it first`() = runTest {
        val s = setup()
        s.socket.prompt(amends = false)
        testScheduler.runCurrent()
        type(s.vm, "Run the linter too")
        assertFalse(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(AskAnswerProblem.Unanswered, s.vm.uiState.value.askProblem)
        assertNull(s.vm.uiState.value.askChoice)
        assertEquals("Run the linter too", s.vm.input.text.toString())
        assertTrue(s.answers().isEmpty())
        assertEquals(emptyList<String>(), submitted)
    }

    @Test
    fun `a message sent while a yes or no waits goes with the one picked`() = runTest {
        val s = setup()
        s.socket.prompt()
        testScheduler.runCurrent()
        type(s.vm, "Run the linter first")
        assertFalse(s.vm.send())
        testScheduler.runCurrent()
        val choice = s.vm.uiState.value.askChoice!!
        assertEquals(listOf(false, true), choice.answers.map { it.refuses })
        assertNull(s.vm.uiState.value.askProblem)
        assertTrue("nothing goes before one is picked", s.answers().isEmpty())
        assertEquals("Run the linter first", s.vm.input.text.toString())

        assertTrue(s.vm.sendWithAnswer(choice.answers.last()))
        testScheduler.runCurrent()
        val frame = s.answers().single()
        assertEquals("input", frame.string("action"))
        assertEquals("2", frame.string("option"))
        assertEquals("p-1", frame.string("dialog"))
        assertEquals("Run the linter first", frame.string("text"))
        assertNull(s.vm.uiState.value.askChoice)
        macTakes(s)
        assertEquals("", s.vm.input.text.toString())
        assertEquals(emptyList<String>(), submitted)
    }

    @Test
    fun `the choice goes with its question, or when it's put away, and the message stays`() =
        runTest {
            val s = setup()
            s.socket.prompt()
            testScheduler.runCurrent()
            type(s.vm, "Keep the old table")
            assertFalse(s.vm.send())
            testScheduler.runCurrent()
            s.vm.cancelAskChoice()
            testScheduler.runCurrent()
            assertNull(s.vm.uiState.value.askChoice)

            assertFalse(s.vm.send())
            testScheduler.runCurrent()
            val answer = s.vm.uiState.value.askChoice!!.answers.first()
            s.socket.prompt(id = "p-2")
            testScheduler.runCurrent()
            assertNull(s.vm.uiState.value.askChoice)
            assertFalse("an answer of the question that's gone", s.vm.sendWithAnswer(answer))
            assertEquals("Keep the old table", s.vm.input.text.toString())
            assertTrue(s.answers().isEmpty())
        }

    @Test
    fun `a command isn't offered as words to an answer`() = runTest {
        val s = setup()
        s.socket.prompt()
        testScheduler.runCurrent()
        type(s.vm, "/compact")
        assertFalse(s.vm.send())
        testScheduler.runCurrent()
        assertNull(s.vm.uiState.value.askChoice)
        assertEquals(AskAnswerProblem.Unanswered, s.vm.uiState.value.askProblem)
        assertTrue(s.answers().isEmpty())
    }

    @Test
    fun `words with a prompt's no go with it as an input on that option`() = runTest {
        val s = setup()
        s.socket.prompt()
        testScheduler.runCurrent()
        val read = s.dialogs.state.value.reads.getValue("t1")
        val no = read.dialog!!.options.last().amendBox("Claude Code")
        assertTrue(s.t.store<AskAnswerStore>().answerInComposer(read, no))
        testScheduler.runCurrent()
        val ask = s.vm.uiState.value.ask!!
        assertTrue(ask.target.option.amends && ask.target.option.refuses)
        assertFalse("no approving with it", ask.target.plan)

        type(s.vm, "Run the linter first")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        val frame = s.answers().single()
        assertEquals("input", frame.string("action"))
        assertEquals("2", frame.string("option"))
        assertEquals("Run the linter first", frame.string("text"))
        assertNull(frame.bool("approve"))
        macTakes(s)
        assertEquals("", s.vm.input.text.toString())
        assertEquals(emptyList<String>(), submitted)
    }

    @Test
    fun `a typed lpm command is the box's answer as written, not expanded`() = runTest {
        val s = setup()
        s.socket.plan()
        testScheduler.runCurrent()
        type(s.vm, "/explain the badge")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals("/explain the badge", s.answers().single().string("text"))
        assertTrue(s.socket.sentOf("lpmCommandExpand").isEmpty())
        assertEquals(emptyList<String>(), submitted)
    }

    @Test
    fun `a video asked for while the question waits is held, box or none`() = runTest {
        val s = setup()
        s.socket.plan()
        testScheduler.runCurrent()
        s.vm.toggleAnswer(AnswerKind.Video)
        testScheduler.runCurrent()
        assertTrue(s.vm.uiState.value.videoIdle)
        assertFalse("the recap", s.vm.send())
        assertEquals(AskAnswerProblem.Unanswered, s.vm.uiState.value.askProblem)
        s.vm.dismissAskProblem()
        s.socket.prompt()
        testScheduler.runCurrent()
        assertFalse("a subject from Send's menu", s.vm.sendVideo(VideoSubject.Default))
        testScheduler.runCurrent()
        assertEquals(AskAnswerProblem.Unanswered, s.vm.uiState.value.askProblem)
        assertTrue(s.answers().isEmpty())
        assertEquals(emptyList<String>(), submitted)
    }

    @Test
    fun `History's Send now and the duplicates' prompt are held too, box or none`() = runTest {
        val s = setup()
        s.vm.sendRaw("Before the question")
        s.socket.plan()
        testScheduler.runCurrent()
        type(s.vm, "A draft")
        s.vm.saveDraft()
        assertEquals(R.string.composer_saved_to_drafts, s.vm.uiState.value.sendWarning)
        s.vm.sendRaw("From History")
        assertEquals(AskAnswerProblem.Unanswered, s.vm.uiState.value.askProblem)
        assertNull("the notice isn't hidden behind an older one", s.vm.uiState.value.sendWarning)
        s.vm.dismissAskProblem()
        s.socket.prompt()
        testScheduler.runCurrent()
        s.vm.sendFirstCopy(s.vm.firstCopy(2)!!, "The duplicates' prompt")
        assertEquals(AskAnswerProblem.Unanswered, s.vm.uiState.value.askProblem)
        assertEquals("what's typed stays", "A draft", s.vm.input.text.toString())
        assertFalse("nor the key bar's replies", s.vm.sendReply("y"))
        testScheduler.runCurrent()
        assertEquals(listOf("Before the question"), submitted)
        assertTrue(s.answers().isEmpty())
        val replied = mutableListOf<String>()
        s.vm.sendRaw("An automation's reply") { replied += it }
        assertEquals(listOf("An automation's reply"), replied)
    }

    @Test
    fun `a Mac without agentDialogInput still gets the message as a prompt`() = runTest {
        val s = setup(features = listOf("agentDialog"))
        s.socket.plan()
        testScheduler.runCurrent()
        type(s.vm, "Keep the tests")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(listOf("Keep the tests"), submitted)
        assertTrue(s.answers().isEmpty())
    }

    @Test
    fun `once the agent moves on, or with no question read, it's a prompt again`() = runTest {
        val s = setup()
        type(s.vm, "No question yet")
        assertTrue(s.vm.send())
        s.socket.prompt()
        s.socket.waits(state = "Working")
        testScheduler.runCurrent()
        type(s.vm, "Moved on")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(listOf("No question yet", "Moved on"), submitted)
        assertTrue(s.answers().isEmpty())
    }

    @Test
    fun `a question read for an earlier wait doesn't hold the message`() = runTest {
        val s = setup()
        s.socket.plan(ts = WAITING_TS - 60_000)
        testScheduler.runCurrent()
        type(s.vm, "A new prompt")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(listOf("A new prompt"), submitted)
        assertTrue(s.answers().isEmpty())
    }

    @Test
    fun `an automation's reply box sends where it sends`() = runTest {
        val s = setup()
        s.socket.plan()
        testScheduler.runCurrent()
        type(s.vm, "Ship it")
        val replied = mutableListOf<String>()
        assertTrue(s.vm.send { replied += it })
        assertEquals(listOf("Ship it"), replied)
        assertTrue(s.answers().isEmpty())
    }

    private companion object {
        const val KEY = "claude_code_t1"
        const val WAITING_TS = 1792089000123L
        val AMEND = listOf("agentDialog", "agentDialogInput", "agentDialogAmend", "lpmCommands")
    }
}
