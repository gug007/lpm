package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.agentRow
import cx.lpm.mobile.core.model.bool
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
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/**
 * The message box writing the answer to a question's text box (the desktop's
 * useComposerAskAnswer; PROTOCOL.md, Answering in words).
 */
@OptIn(ExperimentalCoroutinesApi::class)
class ComposerAskAnswerTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val target = ComposerTarget("t1", "storefront", "Claude", SessionKey.Live)
    private val dictation = DictationStore(makeEngine = { FakeDictationEngine() })
    private val submitted = mutableListOf<String>()

    private class Setup(val t: TestSession, val socket: FakeSocket, val vm: ComposerViewModel) {
        val answers: AskAnswerStore get() = t.store()
        val dialogs: AgentDialogStore get() = t.store()

        fun read(): AgentDialogRead = dialogs.state.value.reads.getValue("t1")

        fun box(key: String): AgentDialogOption = read().dialog!!.options.first { it.key == key }
    }

    private fun TestScope.session(): TestSession {
        val media = FakeMedia(Files.createTempDirectory("ask").toFile())
        val io = StandardTestDispatcher(testScheduler)
        return TestSession(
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
    }

    private fun TestScope.setup(features: List<String> = INPUT): Setup {
        val t = session()
        val socket = t.connectReady(features = features)
        socket.waits()
        t.store<TerminalsStore>().openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        val vm = ComposerViewModel(target, t.sessions, dictation)
        backgroundScope.launch { vm.uiState.collect {} }
        testScheduler.runCurrent()
        return Setup(t, socket, vm)
    }

    private fun FakeSocket.waits(state: String = "Waiting") = receive(
        """{"t":"projects","projects":[{"name":"storefront","running":true,"statusEntries":[""" +
            """{"key":"$KEY","value":"$state","priority":30,"timestamp":1792089000123,""" +
            """"paneID":"t1"}]}]}"""
    )

    private fun FakeSocket.plan(id: String = "d-1") = receive(
        """{"t":"agentDialog","project":"storefront","terminalId":"t1","key":"$KEY","ts":42,""" +
            """"dialog":{"id":"$id","question":"Ready to code?","details":[],"options":[""" +
            """{"key":"1","label":"Yes","description":"","typed":false,"selected":true},""" +
            """{"key":"2","label":"Tell Claude what to change","description":"","typed":true,""" +
            """"input":true,"text":"","approves":true},""" +
            """{"key":"3","label":"Type something.","description":"","typed":true,""" +
            """"input":true,"text":""}]}}"""
    )

    private fun FakeSocket.colors() = receive(
        """{"t":"agentDialog","project":"storefront","terminalId":"t1","key":"$KEY","ts":42,""" +
            """"dialog":{"id":"c-1","question":"Which colors?","details":[],"options":[""" +
            """{"key":"1","label":"Red","description":"","typed":false,"checked":false},""" +
            """{"key":"2","label":"Type something.","description":"","typed":true,""" +
            """"checked":true,"input":true,"text":"Teal"}],""" +
            """"submit":{"key":"\t","label":"Submit","description":"","typed":false}}}"""
    )

    private fun TestScope.type(vm: ComposerViewModel, text: String) {
        vm.input.setTextAndPlaceCursorAtEnd(text)
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
    }

    private fun TestScope.answerIn(s: Setup, key: String): Boolean {
        val taken = s.answers.answerInComposer(s.read(), s.box(key))
        testScheduler.runCurrent()
        return taken
    }

    private fun TestScope.macSays(s: Setup, error: String? = null) {
        val reqId = s.socket.sentOf("answerAgent").last().string("reqId")
        val word = if (error == null) "\"ok\":true" else "\"ok\":false,\"error\":\"$error\""
        s.socket.receive("""{"t":"answerAgent",$word,"reqId":"$reqId"}""")
        testScheduler.runCurrent()
    }

    @Test
    fun `a text box is answered in the message box only while one is on screen`() = runTest {
        val s = setup()
        s.socket.plan()
        testScheduler.runCurrent()
        assertFalse("no message box to take it", answerIn(s, "3"))
        assertNull(s.vm.uiState.value.ask)

        s.vm.composerShown(true)
        assertTrue(answerIn(s, "3"))
        val ask = s.vm.uiState.value.ask!!
        assertEquals("3", ask.target.option.key)
        assertEquals("Ready to code?", ask.target.dialog.question)
        assertEquals("Claude", ask.agent)

        s.vm.composerShown(false)
        testScheduler.runCurrent()
        assertNull("the box left, so the answer is put away", s.vm.uiState.value.ask)
        assertTrue(s.answers.targets.value.isEmpty())
    }

    @Test
    fun `the box's own text starts an empty message box`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.colors()
        testScheduler.runCurrent()
        assertTrue(answerIn(s, "2"))
        assertEquals("Teal", s.vm.input.text.toString())
        assertTrue(s.vm.uiState.value.ask!!.target.option.checked != null)

        s.vm.cancelAsk()
        type(s.vm, "half a thought")
        assertTrue(answerIn(s, "2"))
        assertEquals("what's written stays", "half a thought", s.vm.input.text.toString())
    }

    @Test
    fun `Send writes the message in the box and clears it once the Mac took it`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "3")
        type(s.vm, "Use the green one")
        assertFalse("not a shell command", s.vm.uiState.value.runsAsShell("!ls"))

        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        val frame = s.socket.sentOf("answerAgent").single()
        assertEquals("input", frame.string("action"))
        assertEquals("3", frame.string("option"))
        assertEquals("d-1", frame.string("dialog"))
        assertEquals("Use the green one", frame.string("text"))
        assertNull(frame.bool("approve"))
        assertEquals("kept until the Mac took it", "Use the green one", s.vm.input.text.toString())
        assertTrue(s.socket.sentOf("historyAdd").isEmpty())

        macSays(s)
        assertEquals(emptyList<String>(), submitted)
        assertEquals("", s.vm.input.text.toString())
        assertEquals("", s.vm.uiState.value.composer.text)
        assertEquals("Use the green one", s.socket.sentOf("historyAdd").single().string("text"))
        assertNull(s.vm.uiState.value.ask)
    }

    private fun FakeSocket.sandbox(aside: Boolean) = receive(
        """{"t":"agentDialog","project":"storefront","terminalId":"t1","key":"$KEY",""" +
            """"ts":1792089000123,"dialog":{"id":"s-1","aside":$aside,""" +
            """"question":"Allow example.org in the sandbox?","details":[],"options":[""" +
            """{"key":"1","label":"This session","description":"","typed":false},""" +
            """{"key":"2","label":"Deny","description":"","typed":false}]}}"""
    )

    @Test
    fun `what's typed while the answer is on its way stays`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "3")
        type(s.vm, "Use the green one")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        type(s.vm, "Use the green one Then round the corners")
        macSays(s)
        assertEquals("Then round the corners", s.vm.input.text.toString())
        assertNull(s.vm.uiState.value.ask)
    }

    @Test
    fun `a question asked beside the message box holds no message back`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.sandbox(aside = false)
        testScheduler.runCurrent()
        type(s.vm, "Try the other site")
        assertFalse(s.vm.send())
        assertEquals(emptyList<String>(), submitted)

        s.socket.sandbox(aside = true)
        testScheduler.runCurrent()
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(listOf("Try the other site"), submitted)
        assertTrue(s.socket.sentOf("answerAgent").isEmpty())
    }

    @Test
    fun `an ask for an image waits while the box answers the question`() = runTest {
        val s = setup()
        s.socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[""" +
                """{"id":"t1","label":"Claude","project":"storefront","cli":"claude"}]}"""
        )
        s.vm.toggleAnswer(AnswerKind.Image)
        testScheduler.runCurrent()
        assertEquals(AnswerKind.Image, s.vm.uiState.value.answerKind)
        s.vm.composerShown(true)
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "3")
        assertNull(s.vm.uiState.value.answerKind)
        type(s.vm, "A teal badge")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals("A teal badge", s.socket.sentOf("answerAgent").single().string("text"))
        macSays(s)
        assertEquals("asked for again", AnswerKind.Image, s.vm.uiState.value.answerKind)
    }

    @Test
    fun `a plan's box can go with a yes`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "2")
        assertTrue(s.vm.uiState.value.ask!!.target.plan)
        type(s.vm, "Keep the tests")
        assertTrue(s.vm.answerAsk(approve = true))
        testScheduler.runCurrent()
        val frame = s.socket.sentOf("answerAgent").single()
        assertEquals("2", frame.string("option"))
        assertEquals("Keep the tests", frame.string("text"))
        assertEquals(true, frame.bool("approve"))
    }

    @Test
    fun `a picture goes as its path, and one still uploading holds the answer`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "3")
        type(s.vm, "Like this")
        s.vm.addImage(PickedUri("img:shot"))
        testScheduler.runCurrent()
        assertFalse(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(R.string.composer_still_uploading, s.vm.uiState.value.sendWarning)
        assertTrue(s.socket.sentOf("answerAgent").isEmpty())

        val upload = s.socket.sentOf("upload").single().string("reqId")
        s.socket.receive(
            """{"t":"upload","id":"t1","ok":true,"reqId":"$upload","path":"/up/shot.jpg"}"""
        )
        testScheduler.runCurrent()
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(
            "Like this /up/shot.jpg",
            s.socket.sentOf("answerAgent").single().string("text")
        )
    }

    @Test
    fun `a question that has gone puts the answer away, and keeps the message`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "3")
        type(s.vm, "Use the green one")
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertFalse("one answer at a time", s.vm.send())
        assertEquals(1, s.socket.sentOf("answerAgent").size)
        macSays(s, error = "This prompt was already answered.")
        assertEquals(AskAnswerProblem.Changed, s.vm.uiState.value.askProblem)
        assertNull("put away", s.vm.uiState.value.ask)
        assertEquals("Use the green one", s.vm.input.text.toString())
        assertTrue(s.socket.sentOf("historyAdd").isEmpty())

        s.vm.dismissAskProblem()
        testScheduler.runCurrent()
        assertNull(s.vm.uiState.value.askProblem)
    }

    @Test
    fun `an answer the Mac never takes says so and stays to try again`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "3")
        type(s.vm, "Use the green one")
        assertTrue(s.vm.send())
        testScheduler.advanceTimeBy(10_001)
        testScheduler.runCurrent()
        assertEquals(
            AskAnswerProblem.Failed("Couldn't reach your Mac. Try again."),
            s.vm.uiState.value.askProblem
        )
        assertTrue("still answering", s.vm.uiState.value.ask != null)
        assertEquals("Use the green one", s.vm.input.text.toString())
        assertTrue(s.socket.sentOf("historyAdd").isEmpty())
    }

    @Test
    fun `the answer is put away when the question changes or the agent moves on`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "3")
        type(s.vm, "Use the green one")
        s.socket.plan(id = "d-2")
        testScheduler.runCurrent()
        assertNull("another question", s.vm.uiState.value.ask)
        assertEquals("Use the green one", s.vm.input.text.toString())

        answerIn(s, "3")
        assertTrue(s.vm.uiState.value.ask != null)
        s.socket.waits(state = "Working")
        testScheduler.runCurrent()
        assertNull("the agent moved on", s.vm.uiState.value.ask)

        assertTrue("a prompt again", s.vm.send())
        testScheduler.runCurrent()
        assertEquals(listOf("Use the green one"), submitted)
        assertTrue(s.socket.sentOf("answerAgent").isEmpty())
    }

    @Test
    fun `a question that changed before Send says so and keeps the message`() = runTest {
        val s = setup()
        val store = s.t.store<ComposerSessions>().store("t1", "storefront", "Claude")
        val helper = ComposerAskAnswer(
            "t1",
            "storefront",
            s.t.session,
            store,
            backgroundScope,
            prefill = {},
            warn = {},
            settle = {},
            onSent = { _, _ -> }
        )
        helper.composerShown(true) { BoxedWords.None }
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "3")
        assertTrue(helper.active)

        val read = s.read()
        s.dialogs.apply(read.copy(dialog = read.dialog!!.copy(id = "d-2")))
        assertFalse(helper.send(SendState.Ready("Green"), store.current.activeTab, false))
        assertEquals(AskAnswerProblem.Changed, helper.problem.value)
        assertTrue(s.socket.sentOf("answerAgent").isEmpty())
        testScheduler.runCurrent()
        assertFalse(helper.active)
    }

    @Test
    fun `Esc's put away keeps what's written`() = runTest {
        val s = setup()
        s.vm.composerShown(true)
        s.socket.plan()
        testScheduler.runCurrent()
        answerIn(s, "3")
        type(s.vm, "maybe")
        s.vm.cancelAsk()
        testScheduler.runCurrent()
        assertNull(s.vm.uiState.value.ask)
        assertEquals("maybe", s.vm.input.text.toString())
    }

    @Test
    fun `Demo Mode takes an answer written in the message box`() = runTest {
        val t = session()
        t.enterDemo()
        t.session.client!!.subscribe(DEMO_TERMINAL)
        testScheduler.advanceTimeBy(40_000)
        testScheduler.runCurrent()
        val storefront = t.store<ProjectsStore>().state.value.project("storefront")!!
        val key = agentRow(storefront, DEMO_TERMINAL, t.clock.millis())!!.id
        val dialogs = t.store<AgentDialogStore>()
        backgroundScope.launch { dialogs.follow("storefront", DEMO_TERMINAL, key) }
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()

        val vm = ComposerViewModel(
            ComposerTarget(DEMO_TERMINAL, "storefront", "Claude", SessionKey.Live),
            t.sessions,
            dictation
        )
        backgroundScope.launch { vm.uiState.collect {} }
        vm.composerShown(true)
        val read = dialogs.state.value.read(DEMO_TERMINAL, key)!!
        val box = read.dialog!!.options.single { it.input }
        assertTrue(t.store<AskAnswerStore>().answerInComposer(read, box))
        testScheduler.runCurrent()
        assertEquals("Type something.", vm.uiState.value.ask!!.target.option.label)

        type(vm, "Show the step name")
        assertTrue(vm.send())
        testScheduler.advanceTimeBy(1_000)
        testScheduler.runCurrent()
        assertEquals("", vm.input.text.toString())
        assertNull(vm.uiState.value.ask)
        assertNull(vm.uiState.value.askProblem)
        assertTrue(dialogs.state.value.isAnswered(read))
    }

    private companion object {
        const val DEMO_TERMINAL = "demo-storefront-claude"
        const val KEY = "claude_code_t1"
        val INPUT = listOf("agentDialog", "agentDialogInput")
    }
}
