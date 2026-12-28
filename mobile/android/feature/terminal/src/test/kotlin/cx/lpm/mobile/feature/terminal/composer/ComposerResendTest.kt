package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.conversation.UnansweredPrompt
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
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
 * "Edit and Resend" on a Claude Code prompt: the composer edits that prompt, and its Send
 * rewinds to before it, stopping a turn at work, then sends the edit (PROTOCOL.md,
 * rewindAgent's `stop`).
 */
@OptIn(ExperimentalCoroutinesApi::class)
class ComposerResendTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val target = ComposerTarget("t1", "storefront", "Claude", SessionKey.Live)
    private val dictation = DictationStore(makeEngine = { FakeDictationEngine() })
    private val submitted = mutableListOf<String>()

    private class Setup(val t: TestSession, val socket: FakeSocket, val vm: ComposerViewModel) {
        val composer: ComposerState get() = vm.uiState.value.composer
        val resend: ComposerResendState get() = vm.resending.value

        fun rewinds(): List<JsonObject> = socket.sentOf("rewindAgent")
    }

    private fun TestScope.setup(
        features: List<String> = listOf(LpmClient.REWIND_AGENT_FEATURE),
        cli: String = "claude",
        draft: String = ""
    ): Setup {
        val media = FakeMedia(Files.createTempDirectory("resend").toFile())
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
        val socket = t.connectReady(features = features)
        t.store<TerminalsStore>().openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        val vm = ComposerViewModel(target, t.sessions, dictation)
        backgroundScope.launch { vm.uiState.collect {} }
        backgroundScope.launch { vm.resending.collect {} }
        val s = Setup(t, socket, vm)
        receive(s, conversation(EDITED, LATER, edit(LATER_EDIT)))
        if (draft.isNotEmpty()) {
            t.store<ComposerSessions>().store(
                "t1",
                "storefront",
                "Claude"
            ).setText(draft)
        }
        t.session.editPrompt(terminal(cli), "Fix the badge", "t1/p1", images = 0)
        testScheduler.runCurrent()
        return s
    }

    private fun terminal(cli: String) =
        TerminalInfo("t1", "Claude", "storefront", 80, 24, false, false, "", cli)

    private fun TestScope.receive(s: Setup, frame: String) {
        s.socket.receive(frame)
        testScheduler.runCurrent()
    }

    private fun TestScope.type(s: Setup, text: String) {
        s.vm.input.setTextAndPlaceCursorAtEnd(text)
        Snapshot.sendApplyNotifications()
        testScheduler.runCurrent()
    }

    private fun TestScope.answerRewind(s: Setup, error: String? = null) {
        val reqId = s.rewinds().last().string("reqId")
        val outcome = if (error == null) """"ok":true""" else """"ok":false,"error":"$error""""
        receive(s, """{"t":"rewindAgent",$outcome,"reqId":"$reqId"}""")
    }

    @Test
    fun `edit and resend ties the composer to the prompt where Claude Code can rewind`() = runTest {
        val s = setup()
        assertEquals("Fix the badge", s.composer.text)
        assertEquals(ComposerEdit("t1/p1", PROMPT_AT), s.composer.editing)
    }

    @Test
    fun `without the Mac's rewind or Claude Code it is a new message`() = runTest {
        assertNull(setup(features = emptyList()).composer.editing)
        assertNull(setup(cli = "codex").composer.editing)
    }

    @Test
    fun `send rewinds with stop, then sends the edit and leaves edit mode`() = runTest {
        val s = setup()
        receive(s, conversation(EDITED, LATER))
        type(s, "Fix the cart badge")
        assertFalse(s.vm.send())
        testScheduler.runCurrent()
        val rewind = s.rewinds().single()
        assertEquals("t1/p1", rewind.string("item"))
        assertEquals("conversation", rewind.string("restore"))
        assertEquals(true, rewind.bool("stop"))
        assertTrue(s.resend.busy)
        assertTrue(submitted.isEmpty())

        answerRewind(s)
        assertEquals(listOf("Fix the cart badge"), submitted)
        assertNull(s.composer.editing)
        assertEquals("", s.composer.text)
        assertFalse(s.resend.busy)
        assertEquals(1, s.resend.sent)
    }

    @Test
    fun `changed files ask first, and cancel keeps the edit`() = runTest {
        val s = setup()
        assertFalse(s.vm.send())
        testScheduler.runCurrent()
        assertEquals(ConversationRewind.plan(itemsOf(s), "t1/p1"), s.resend.asking)
        assertEquals(1, s.resend.asking?.changed)
        assertTrue(s.rewinds().isEmpty())

        s.vm.dismissResendAsk()
        testScheduler.runCurrent()
        assertNull(s.resend.asking)
        assertEquals("Fix the badge", s.composer.text)
        assertEquals("t1/p1", s.composer.editing?.item)

        s.vm.send()
        s.vm.resendRewinding(code = true)
        testScheduler.runCurrent()
        assertEquals("both", s.rewinds().single().string("restore"))
        assertEquals(true, s.rewinds().single().bool("stop"))
        answerRewind(s)
        assertEquals(listOf("Fix the badge"), submitted)
    }

    @Test
    fun `a failed rewind says why and keeps the text and the edit`() = runTest {
        val s = setup()
        receive(s, conversation(EDITED))
        s.vm.send()
        testScheduler.runCurrent()
        answerRewind(s, "Claude didn't stop. Check the terminal.")
        assertEquals("Claude didn't stop. Check the terminal.", s.resend.failure)
        assertFalse(s.resend.busy)
        assertTrue(submitted.isEmpty())
        assertEquals("Fix the badge", s.composer.text)
        assertEquals("t1/p1", s.composer.editing?.item)
        s.vm.dismissResendFailure()
        testScheduler.runCurrent()
        assertNull(s.resend.failure)
    }

    @Test
    fun `a prompt gone from the conversation sends as a new message`() = runTest {
        val s = setup()
        receive(s, conversation("""{"id":"t1/p9","kind":"prompt","text":"Start over"}"""))
        assertTrue(s.vm.send())
        testScheduler.runCurrent()
        assertTrue(s.rewinds().isEmpty())
        assertEquals(listOf("Fix the badge"), submitted)
        assertNull(s.composer.editing)
    }

    @Test
    fun `the edit goes from its own prompt tab, and Send waits meanwhile`() = runTest {
        val s = setup()
        receive(s, conversation(EDITED))
        s.vm.send()
        testScheduler.runCurrent()
        s.vm.newTab()
        type(s, "Another thought")
        assertFalse(s.vm.send())
        testScheduler.runCurrent()
        assertTrue(submitted.isEmpty())
        assertEquals(1, s.rewinds().size)

        answerRewind(s)
        assertEquals(listOf("Fix the badge"), submitted)
        assertEquals(listOf("Another thought"), s.composer.tabs.map { it.text })
        assertEquals("Another thought", s.vm.input.text.toString())
        assertNull(s.composer.editing)
    }

    @Test
    fun `each prompt tab keeps its own edit`() = runTest {
        val s = setup()
        s.vm.newTab()
        testScheduler.runCurrent()
        assertNull(s.composer.editing)
        s.vm.switchTab(0)
        testScheduler.runCurrent()
        assertEquals("t1/p1", s.composer.editing?.item)
    }

    @Test
    fun `Send when done waits for the edit, which would rewind, to be over`() = runTest {
        val s = setup(features = listOf(LpmClient.REWIND_AGENT_FEATURE, "queuedPrompts"))
        val now = System.currentTimeMillis()
        receive(s, """{"t":"projects","projects":[{"name":"storefront","running":true}]}""")
        receive(
            s,
            """{"t":"terminals","project":"storefront","terminals":[{"id":"t1",""" +
                """"label":"Claude","project":"storefront","cli":"claude"}]}"""
        )
        receive(
            s,
            """{"t":"status","project":"storefront","status":[{"key":"claude_code_t1",""" +
                """"value":"Running","timestamp":$now,"paneID":"t1","turnStart":$now}]}"""
        )
        assertTrue(s.vm.uiState.value.queue.canQueue)
        assertFalse(s.vm.sendWhenDone())
        testScheduler.runCurrent()
        assertTrue(s.socket.sentOf("queuePrompt").isEmpty())
        assertEquals("Fix the badge", s.composer.text)

        s.vm.cancelEdit()
        type(s, "Also bump the version")
        assertTrue(s.vm.sendWhenDone())
        testScheduler.runCurrent()
        val queued = s.socket.sentOf("queuePrompt").single()
        assertEquals("Also bump the version", queued.string("text"))
    }

    @Test
    fun `edit and resend focuses the message box`() = runTest {
        val s = setup()
        assertEquals(1, s.composer.focusAsked)
    }

    @Test
    fun `cancel keeps what was typed before the edit`() = runTest {
        val s = setup(draft = "check the totals")
        assertEquals("check the totals\n\nFix the badge", s.composer.text)
        s.vm.cancelEdit()
        testScheduler.runCurrent()
        assertEquals("check the totals", s.composer.text)
    }

    @Test
    fun `a prompt Claude went back to before comes with its pictures`() = runTest {
        val s = setup(
            features = listOf(
                LpmClient.REWIND_AGENT_FEATURE,
                LpmClient.CONVERSATION_IMAGES_FEATURE
            )
        )
        s.vm.cancelEdit()
        testScheduler.runCurrent()
        s.t.session.putBackPrompt(terminal("claude"), "Fix the badge", "t1/p1", images = 2)
        testScheduler.runCurrent()
        assertEquals("Fix the badge", s.composer.text)
        assertNull(s.composer.editing)
        assertEquals(2, s.composer.attachments.size)
        assertEquals(
            listOf("t1/p1", "t1/p1"),
            s.socket.sentOf("conversationImage").map { it.string("item") }
        )
    }

    @Test
    fun `a message for an agent at work that Claude hands back comes as it was written`() =
        runTest {
            val s = setup()
            s.vm.cancelEdit()
            testScheduler.runCurrent()
            val sent = ConversationAgentsTray.forwarded("reviewer", "Also tests")
            s.t.session.takeBack(terminal("claude"), UnansweredPrompt(sent))
            testScheduler.runCurrent()
            assertEquals("Also tests", s.composer.text)
        }

    @Test
    fun `cancel puts the message box back as it was before the edit`() = runTest {
        val s = setup()
        s.vm.cancelEdit()
        testScheduler.runCurrent()
        assertNull(s.composer.editing)
        assertEquals("", s.composer.text)
        assertTrue(s.rewinds().isEmpty())
        assertTrue(submitted.isEmpty())
    }

    private fun itemsOf(s: Setup) =
        s.t.store<ConversationStore>().state.value.lists["t1"]?.items.orEmpty()

    private companion object {
        const val PROMPT_AT = 1_792_089_000_123L
        const val EDITED =
            """{"id":"t1/p1","kind":"prompt","text":"Fix the badge","at":$PROMPT_AT}"""
        const val LATER = """{"id":"t1/a1","kind":"text","text":"Done."}"""
        const val LATER_EDIT = "t1/e1"

        fun edit(id: String) =
            """{"id":"$id","kind":"tool","what":"edit","verb":"Edited","subject":"Badge.tsx",""" +
                """"path":"Badge.tsx","state":"done"}"""

        fun conversation(vararg items: String) =
            """{"t":"conversation","id":"t1","project":"storefront","ok":true,"reset":true,""" +
                """"items":[${items.joinToString(",")}]}"""
    }
}
