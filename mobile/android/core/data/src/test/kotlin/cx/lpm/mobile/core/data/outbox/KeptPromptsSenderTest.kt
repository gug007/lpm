package cx.lpm.mobile.core.data.outbox

import cx.lpm.mobile.core.data.link.QueuedAction
import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.terminals.TerminalHooks
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.KeptPrompt
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class KeptPromptsSenderTest {
    private val news = mutableListOf<Pair<String, String?>>()

    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun SessionHarness.sender() = KeptPromptsSender(
        session, outbox, prefs, credentials, macStore, clock, clients, prober,
        ThisDevice("Test Phone")
    )

    private fun SessionHarness.keep(
        id: String,
        mac: String,
        tab: String = "tab-1",
        text: String = "do $id"
    ) = outbox.add(
        KeptPrompt(
            id = id, mac = mac, project = "shop", terminal = "term-1", tab = tab,
            label = "Claude", agent = "claude", text = text, queuedAt = clock.millis()
        )
    )

    private fun TestScope.sweep(h: SessionHarness) = launch {
        h.sender().sendWaiting { news += it.prompt.id to it.failure }
    }.also { settle() }

    private fun FakeSocket.answer(id: String, error: String? = null) {
        val asked = sentOf("queuePrompt").last { it.string("id") == id }
        val refused = error?.let { ""","ok":false,"error":"$it"""" }.orEmpty()
        receive("""{"t":"queued","rev":1,"items":[],"reqId":"${asked.string("reqId")}"$refused}""")
    }

    private val SessionHarness.active: String get() = session.state.value.activeMacId!!

    @Test
    fun `the live Mac takes them in order over its link`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("queuedPrompts"))
        h.keep("a", h.active)
        h.keep("b", h.active)
        val sweep = sweep(h)
        assertEquals("tab-1", socket.sentOf("queuePrompt").single().string("tabKey"))
        assertTrue("on its way, so nothing else sends it", "a" in h.outbox.sending)
        socket.answer("a")
        settle()
        socket.answer("b")
        settle()
        sweep.join()
        assertTrue(h.outbox.prompts.value.isEmpty())
        assertEquals("told of only from the background", emptyList<Any>(), news)
    }

    @Test
    fun `a Mac that says nothing keeps the prompt for next time`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("queuedPrompts"))
        h.keep("a", h.active)
        val sweep = sweep(h)
        settle(15_001)
        sweep.join()
        assertEquals(1, socket.sentOf("queuePrompt").size)
        assertEquals(listOf("a"), h.outbox.waiting.map { it.id })
        assertEquals(listOf("a"), PromptOutbox(h.outboxFile, h.clock::millis).waiting.map { it.id })
    }

    @Test
    fun `a closed tab's prompt goes to the project's drafts, as it was written`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("queuedPrompts"))
        h.keep("a", h.active, text = ConversationAgentsTray.forwarded("reviewer", "do a"))
        val sweep = sweep(h)
        socket.answer("a", "That tab isn't open on the Mac any more.")
        settle(4_001)
        assertEquals("shop", socket.sentOf("terminals").last().string("project"))
        socket.answer("a", "That tab isn't open on the Mac any more.")
        settle()
        sweep.join()
        assertEquals("do a", socket.sentOf("historySaveDraft").single().string("message"))
        assertTrue(h.outbox.prompts.value.isEmpty())
        assertTrue(news.single().second!!.startsWith("Its tab is closed."))
    }

    @Test
    fun `a project's tabs are waited for once, however many it refuses`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("queuedPrompts"))
        h.keep("a", h.active)
        h.keep("b", h.active)
        val sweep = sweep(h)
        socket.answer("a", "Gone")
        settle(4_001)
        socket.answer("a", "Gone")
        settle()
        socket.answer("b", "Gone")
        settle()
        sweep.join()
        assertEquals(
            listOf("do a", "do b"),
            socket.sentOf("historySaveDraft").map {
                it.string("message")
            }
        )
        assertTrue(h.outbox.prompts.value.isEmpty())
    }

    @Test
    fun `one refused by an open tab stops and says why`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("queuedPrompts"))
        h.keep("a", h.active)
        val sweep = sweep(h)
        val why = "Only an agent's tab holds prompts for later."
        socket.answer("a", why)
        settle()
        socket.receive(
            """{"t":"terminals","project":"shop","terminals":[{"id":"term-9","tabKey":"tab-1"}]}"""
        )
        settle(4_001)
        socket.answer("a", why)
        settle()
        sweep.join()
        assertEquals(why, h.outbox.prompts.value.single().failure)
        assertEquals(listOf<Pair<String, String?>>("a" to why), news)
    }

    @Test
    fun `another Mac gets its own over a short link of its own`() = runTest {
        val h = SessionHarness(this)
        h.connectReady(features = listOf("queuedPrompts"))
        val other = MacRecord("L-2", "srv-2", "mini", hosts = listOf("192.168.1.30"), port = 8765)
        h.macStore.saveRecords(h.macStore.loadRecords() + other)
        h.credentials.save("dev-2", "tok-2", "L-2")
        h.prober.reachable += "192.168.1.30"
        h.keep("a", "L-2")
        h.keep("gone", "L-9")
        val sweep = sweep(h)
        val link = h.transport.last
        link.open()
        settle()
        link.receive("""{"t":"ready","serverId":"srv-2","features":["queuedPrompts"]}""")
        settle()
        link.answer("a")
        settle(501)
        sweep.join()
        assertTrue(link.closed)
        assertTrue("a Mac no longer saved takes its own along", h.outbox.prompts.value.isEmpty())
    }

    @Test
    fun `a Mac that says nothing doesn't hold up another`() = runTest {
        val h = SessionHarness(this)
        h.connectReady(features = listOf("queuedPrompts"))
        val other = MacRecord("L-2", "srv-2", "mini", hosts = listOf("192.168.1.30"), port = 8765)
        h.macStore.saveRecords(h.macStore.loadRecords() + other)
        h.credentials.save("dev-2", "tok-2", "L-2")
        h.prober.reachable += "192.168.1.30"
        h.keep("silent", h.active)
        h.keep("a", "L-2")
        val sweep = sweep(h)
        val link = h.transport.last
        link.open()
        settle()
        link.receive("""{"t":"ready","serverId":"srv-2","features":["queuedPrompts"]}""")
        settle()
        link.answer("a")
        settle()
        assertEquals(listOf("silent"), h.outbox.waiting.map { it.id })
        settle(15_001)
        sweep.join()
    }

    @Test
    fun `after a week it stops, and a week later it's let go`() = runTest {
        val h = SessionHarness(this)
        val mac = h.savedMac()
        h.keep("a", mac.localId)
        testScheduler.advanceTimeBy(KeptPrompt.LIFETIME_MS + 1)
        sweep(h).join()
        assertEquals("Your Mac didn't answer for a week.", news.single().second)
        assertFalse(h.outbox.prompts.value.isEmpty())
        testScheduler.advanceTimeBy(KeptPrompt.LIFETIME_MS + 1)
        sweep(h).join()
        assertTrue(h.outbox.prompts.value.isEmpty())
    }

    @Test
    fun `only an agent's prompt is kept`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("queuedPrompts"))
        socket.receive(
            """{"t":"terminals","project":"shop","terminals":[""" +
                """{"id":"term-1","tabKey":"tab-1","cli":"claude"},{"id":"term-2"}]}"""
        )
        settle()
        val store = h.session.store<KeptPromptsStore>()
        assertFalse(store.keep("npm test", "term-2", "shop", "Shell", null))
        assertTrue(store.keep("ship it", "term-1", "shop", "Claude", null))
        val id = h.outbox.prompts.value.single().id
        assertFalse("typed in at first", store.leavesToOutbox(id, "term-1", "shop"))
        testScheduler.advanceTimeBy(QueuedAction.LIFETIME_MS + 1)
        assertTrue("queued on the Mac later on", store.leavesToOutbox(id, "term-1", "shop"))
    }

    private fun FakeSocket.asks(value: String = "Waiting") = receive(
        """{"t":"projects","projects":[{"name":"shop","running":true,"statusEntries":[""" +
            """{"key":"k","value":"$value","priority":30,"timestamp":1792089000123,""" +
            """"paneID":"term-1"}]}]}"""
    )

    private fun SessionHarness.showTerminal() = terminals.openTerminalScreen(
        "term-1",
        this,
        TerminalHooks({ _, _, _, _ -> }, {}, {}, { _, done -> done("") })
    )

    @Test
    fun `one kept while the link was down isn't typed into a question`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("queuedPrompts"))
        h.showTerminal()
        h.keep("a", h.active)
        val store = h.session.store<KeptPromptsStore>()
        socket.asks("Running")
        settle()
        assertFalse(store.leavesToOutbox("a", "term-1", "shop"))
        socket.asks()
        settle()
        assertTrue(store.leavesToOutbox("a", "term-1", "shop"))
    }

    @Test
    fun `without the Mac's queue it's the message box's again`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        h.showTerminal()
        h.keep("a", h.active)
        socket.asks()
        settle()
        val store = h.session.store<KeptPromptsStore>()
        assertFalse(store.leavesToOutbox("a", "term-1", "shop"))
        testScheduler.advanceTimeBy(QueuedAction.LIFETIME_MS + 1)
        assertFalse(store.leavesToOutbox("a", "term-1", "shop"))
    }

    @Test
    fun `the Mac's queue holds it while the agent on screen asks`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("queuedPrompts"))
        h.showTerminal()
        h.keep("a", h.active)
        socket.asks("Running")
        settle()
        sweep(h).join()
        assertTrue("it's typed in on screen", socket.sentOf("queuePrompt").isEmpty())
        socket.asks()
        settle()
        val sweep = sweep(h)
        assertEquals(1, socket.sentOf("queuePrompt").size)
        socket.answer("a")
        settle()
        sweep.join()
        assertTrue(h.outbox.prompts.value.isEmpty())
    }
}
