package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.services.ServiceLogsStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.OpenAgent
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.feature.terminal.conversation.ConversationTarget
import cx.lpm.mobile.feature.terminal.conversation.ConversationViewModel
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

/** The chat's question card and the message box under it, answering one question together. */
@OptIn(ExperimentalCoroutinesApi::class)
class ComposerAskCardTest {
    @get:Rule
    val main = MainDispatcherRule()

    private val submitted = mutableListOf<String>()

    private class Phone(
        private val test: TestScope,
        val t: TestSession,
        val socket: FakeSocket,
        val box: ComposerViewModel,
        val chat: ConversationViewModel
    ) {
        val read: AgentDialogRead
            get() = t.store<AgentDialogStore>().state.value.reads.getValue("t1")

        val ask: AgentAsk get() = AgentAsk(read, input = true, form = true)

        val text: String get() = box.input.text.toString()

        fun option(key: String) = read.dialog!!.options.first { it.key == key }

        fun settle(ms: Long = 0) {
            test.testScheduler.advanceTimeBy(ms)
            test.testScheduler.runCurrent()
        }

        fun answers(key: String) {
            assertTrue(chat.answerInComposer(ask, option(key)))
            settle()
        }

        fun type(words: String) {
            box.input.setTextAndPlaceCursorAtEnd(words)
            Snapshot.sendApplyNotifications()
            settle()
        }

        fun send(): Boolean = box.send().also { settle() }

        /** What each answer sent did, the last still waiting for the Mac's word. */
        fun sent() = socket.sentOf("answerAgent").map { frame ->
            val form = frame.obj("form")
            listOfNotNull(
                frame.string("option") ?: form?.string("kind"),
                frame.string("text") ?: form?.int("to")?.toString()
            )
        }

        fun macSays(error: String? = null) {
            val reqId = socket.sentOf("answerAgent").last().string("reqId")
            val word = if (error == null) "\"ok\":true" else "\"ok\":false,\"error\":\"$error\""
            socket.receive("""{"t":"answerAgent",$word,"reqId":"$reqId"}""")
            settle()
        }

        fun shows(dialog: String, ts: Long = TS) {
            socket.receive(
                """{"t":"agentDialog","project":"storefront","terminalId":"t1","key":"$KEY",""" +
                    """"ts":$ts,"dialog":$dialog}"""
            )
            settle()
        }
    }

    private fun TestScope.phone(): Phone {
        val media = FakeMedia(Files.createTempDirectory("card").toFile())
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
        val socket = t.connectReady(
            features = listOf("agentDialog", "agentDialogForm", "agentDialogInput")
        )
        socket.receive(
            """{"t":"projects","projects":[{"name":"storefront","running":true,""" +
                """"statusEntries":[{"key":"$KEY","value":"Waiting","priority":30,""" +
                """"timestamp":$TS,"paneID":"t1"}]}]}"""
        )
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[""" +
                """{"id":"t1","label":"Claude","project":"storefront","cli":"claude"}]}"""
        )
        t.store<TerminalsStore>().openTerminalScreen(
            "t1",
            this,
            TerminalHooks({ _, _, _, _ -> }, {}, { submitted += it }, { _, done -> done("") })
        )
        val box = ComposerViewModel(
            ComposerTarget("t1", "storefront", "Claude", SessionKey.Live),
            t.sessions,
            DictationStore(makeEngine = { FakeDictationEngine() })
        )
        backgroundScope.launch { box.uiState.collect {} }
        box.composerShown(true)
        val chat = ConversationViewModel(
            ConversationTarget("t1", "storefront", SessionKey.Live),
            t.sessions,
            t.clock
        )
        testScheduler.runCurrent()
        return Phone(this, t, socket, box, chat)
    }

    /** A form's question at [tab] of Color, Size and Submit. */
    private fun form(tab: Int, color: Boolean = false, size: Boolean = false): String {
        val tabs = listOf("Color" to color, "Size" to size, "Submit" to true)
            .mapIndexed { i, (label, done) ->
                """{"label":"$label","done":$done,"current":${i == tab}}"""
            }.joinToString(",")
        val options = if (tab == 2) {
            """{"key":"1","label":"Submit answers"},{"key":"2","label":"Cancel"}"""
        } else {
            """{"key":"1","label":"Default"},""" +
                """{"key":"2","label":"Something else","typed":true,"input":true,"text":""}"""
        }
        val question = listOf("Which color?", "Which size?", "Review your answers")[tab]
        return """{"id":"f-$tab-$color-$size","question":"$question","details":[],""" +
            """"options":[$options],"tabs":[$tabs]}"""
    }

    private fun pages(id: String, login: Boolean = false, own: String = "") =
        """{"id":"$id","question":"Which pages?","details":[],"options":[""" +
            """{"key":"1","label":"Login","checked":$login},""" +
            """{"key":"2","label":"Something else","typed":true,"checked":${own.isNotEmpty()},""" +
            """"input":true,"text":"$own"}],"submit":{"key":"\t","label":"Submit"}}"""

    @Test
    fun `an answer begun for one question of a form is never another's`() = runTest {
        val phone = phone()
        phone.shows(form(0))
        phone.answers("2")
        phone.type("A warm green")
        phone.shows(form(1))
        assertEquals("Which color?", phone.box.uiState.value.ask?.target?.about)
        assertTrue(phone.send())
        assertEquals("back to its own question first", listOf(listOf("tab", "0")), phone.sent())
        phone.macSays()
        phone.shows(form(0))
        assertEquals(listOf("2", "A warm green"), phone.sent().last())
        phone.macSays()
        assertEquals("", phone.text)
        assertEquals(emptyList<String>(), submitted)
    }

    @Test
    fun `a form that can't go back keeps the answer and says so`() = runTest {
        val phone = phone()
        phone.shows(form(0))
        phone.answers("2")
        phone.type("A warm green")
        phone.shows(form(1))
        assertTrue(phone.send())
        phone.macSays(error = "This prompt was already answered.")
        assertEquals(
            AskAnswerProblem.Failed("This prompt was already answered."),
            phone.box.uiState.value.askProblem
        )
        assertEquals(1, phone.sent().size)
        assertEquals("A warm green", phone.text)
    }

    @Test
    fun `a refusal for another reason says the Mac's own, and the answer can go again`() = runTest {
        val phone = phone()
        phone.shows(form(0))
        phone.answers("2")
        phone.type("A warm green")
        assertTrue(phone.send())
        val why = "There is unsent text in the terminal. Open the tab to answer."
        phone.macSays(error = why)
        assertEquals(AskAnswerProblem.Failed(why), phone.box.uiState.value.askProblem)
        assertEquals("2", phone.box.uiState.value.ask?.target?.option?.key)
        assertEquals("A warm green", phone.text)
        assertTrue(phone.send())
        assertEquals(List(2) { listOf("2", "A warm green") }, phone.sent())
    }

    @Test
    fun `an own choice typed below goes in with the card's Submit`() = runTest {
        val phone = phone()
        phone.shows(pages("p-1"))
        phone.answers("2")
        phone.type("and the blog")
        phone.chat.pick(phone.ask, phone.option("1"))
        phone.settle()
        phone.macSays()
        phone.shows(pages("p-2", login = true))
        assertEquals("still being written", "2", phone.box.uiState.value.ask?.target?.option?.key)
        phone.chat.pick(phone.ask, phone.read.dialog!!.submit!!)
        phone.settle()
        assertEquals(listOf(listOf("1"), listOf("2", "and the blog")), phone.sent())
        phone.macSays()
        assertEquals("", phone.text)
        phone.shows(pages("p-3", login = true, own = "and the blog"))
        assertEquals(listOf("\t"), phone.sent().last())
    }

    @Test
    fun `an own choice too long to add keeps Submit from going`() = runTest {
        val phone = phone()
        phone.shows(pages("p-1", login = true))
        phone.answers("2")
        phone.type("a".repeat(1_001))
        phone.chat.pick(phone.ask, phone.read.dialog!!.submit!!)
        phone.settle()
        assertEquals(AskAnswerProblem.TooLong, phone.box.uiState.value.askProblem)
        assertEquals(emptyList<Any>(), phone.sent())
    }

    @Test
    fun `an answer over a thousand characters says so and stays whole`() = runTest {
        val phone = phone()
        phone.shows(form(0))
        phone.answers("2")
        val long = "a".repeat(1_001)
        phone.type(long)
        assertFalse(phone.send())
        assertEquals(AskAnswerProblem.TooLong, phone.box.uiState.value.askProblem)
        assertEquals(long, phone.text)
        assertEquals(emptyList<Any>(), phone.sent())
        phone.type(long.drop(1))
        assertTrue(phone.send())
        assertEquals(listOf(listOf("2", long.drop(1))), phone.sent())
    }

    @Test
    fun `an added choice is taken back by sending it empty`() = runTest {
        val phone = phone()
        phone.shows(pages("p-1", login = true, own = "Blog"))
        phone.answers("2")
        assertEquals("Blog", phone.text)
        phone.type("")
        assertTrue(phone.box.uiState.value.canSend)
        assertTrue(phone.send())
        assertEquals(listOf(listOf("2", "")), phone.sent())
    }

    @Test
    fun `an empty answer to a plain box still sends nothing`() = runTest {
        val phone = phone()
        phone.shows(form(0))
        phone.answers("2")
        assertFalse(phone.box.uiState.value.canSend)
        assertFalse(phone.send())
        assertEquals(emptyList<Any>(), phone.sent())
    }

    @Test
    fun `cancelling a form hands back the answers written in it`() = runTest {
        val phone = phone()
        phone.shows(form(0))
        phone.answers("2")
        phone.type("A warm green")
        phone.send()
        phone.macSays()
        phone.shows(form(1, color = true))
        phone.answers("2")
        phone.type("Extra wide")
        phone.send()
        phone.macSays()
        phone.shows(form(2, color = true, size = true))
        assertEquals("", phone.text)
        phone.chat.act(phone.ask, AgentFormAction.Cancel)
        phone.settle()
        assertEquals("not before the Mac did it", "", phone.text)
        phone.macSays()
        assertEquals("A warm green\n\nExtra wide", phone.text)
    }

    @Test
    fun `Cancel on the last step hands them back, and answers sent don't come back later`() =
        runTest {
            val phone = phone()
            phone.shows(form(0))
            phone.answers("2")
            phone.type("A warm green")
            phone.send()
            phone.macSays()
            phone.shows(form(2, color = true, size = true))
            phone.chat.pick(phone.ask, phone.option("2"))
            phone.settle()
            phone.macSays()
            assertEquals("A warm green", phone.text)

            phone.type("")
            phone.shows(form(0), ts = TS + 1)
            phone.chat.act(phone.ask, AgentFormAction.Cancel)
            phone.settle()
            phone.macSays()
            assertEquals("the ones of the form before are gone", "", phone.text)
        }

    @Test
    fun `a message in a helper's chat waits, never answering Claude's question`() = runTest {
        val phone = phone()
        phone.box.chatShown(true)
        phone.t.store<ConversationStore>()
            .openAgent("t1", OpenAgent("a1", "Find callers", working = true))
        phone.shows(form(0))
        phone.type("Also check the tests folder")
        assertFalse(phone.send())
        assertEquals(AskAnswerProblem.Unanswered, phone.box.uiState.value.askProblem)
        assertEquals(emptyList<Any>(), phone.sent())
        assertEquals(emptyList<String>(), submitted)
        assertEquals("Also check the tests folder", phone.text)

        phone.t.store<ConversationStore>().openAgent("t1", null)
        assertTrue("back in Claude's own chat it's the answer", phone.send())
        assertEquals(listOf(listOf("2", "Also check the tests folder")), phone.sent())
    }

    @Test
    fun `an answer begun in the card is sent from a helper's chat too`() = runTest {
        val phone = phone()
        phone.box.chatShown(true)
        phone.t.store<ConversationStore>()
            .openAgent("t1", OpenAgent("a1", "Find callers", working = true))
        phone.shows(form(0))
        phone.answers("2")
        phone.type("A warm green")
        assertTrue(phone.send())
        assertEquals(listOf(listOf("2", "A warm green")), phone.sent())
    }

    private companion object {
        const val KEY = "claude_code_t1"
        const val TS = 1792089000123L
    }
}
