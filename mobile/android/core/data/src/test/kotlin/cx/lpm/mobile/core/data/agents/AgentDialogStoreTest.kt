package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.data.testing.settleAlive
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.long
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AgentDialogStoreTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun FakeSocket.dialog(id: String? = "d-1", key: String = KEY) = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"$key","ts":42,""" +
            """"dialog":${if (id == null) "null" else dialogJson(id)}}"""
    )

    private fun dialogJson(id: String) =
        """{"id":"$id","question":"Run it?","details":[],"options":[""" +
            """{"key":"1","label":"Yes","description":"","typed":false},""" +
            """{"key":"2","label":"Type something.","description":"","typed":true}]}"""

    private fun TestScope.ready(): Pair<FakeSocket, AgentDialogStore> {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("agentDialog", "answerAgent"))
        return socket to h.session.store()
    }

    @Test
    fun `follow asks again until the Mac reads a dialog`() = runTest {
        val (socket, store) = ready()
        backgroundScope.launch { store.follow("api", "t-1", KEY) }
        settle()
        assertEquals(1, socket.sentOf("agentDialog").size)
        val frame = socket.sentOf("agentDialog").single()
        assertEquals("api", frame.string("project"))
        assertEquals("t-1", frame.string("terminalId"))

        socket.dialog(id = null)
        settleAlive(socket, 1_000)
        assertEquals(2, socket.sentOf("agentDialog").size)
        settleAlive(socket, 2_000)
        assertEquals(3, socket.sentOf("agentDialog").size)

        socket.dialog()
        settleAlive(socket, 6_000)
        assertEquals(
            "a dialog on screen ends the quick asking",
            3,
            socket.sentOf("agentDialog").size
        )
        settleAlive(socket, 1_000)
        assertEquals("then it's looked at every few seconds", 4, socket.sentOf("agentDialog").size)
        assertEquals("d-1", store.state.value.read("t-1", KEY)?.dialog?.id)
        assertNull("another report's dialog isn't this row's", store.state.value.read("t-1", "x"))
    }

    @Test
    fun `follow tries five times, then looks every few seconds`() = runTest {
        val (socket, store) = ready()
        backgroundScope.launch { store.follow("api", "t-1", KEY) }
        settleAlive(socket, 30_000)
        assertEquals(5, socket.sentOf("agentDialog").size)
        settleAlive(socket, 3_000)
        assertEquals(6, socket.sentOf("agentDialog").size)
    }

    @Test
    fun `a Mac without the feature is never asked`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        val store = h.session.store<AgentDialogStore>()
        assertFalse(store.available)
        backgroundScope.launch { store.follow("api", "t-1", KEY) }
        settle()
        assertTrue(socket.sentOf("agentDialog").isEmpty())
    }

    @Test
    fun `a pick names its report and dialog, then waits for the agent to move on`() = runTest {
        val (socket, store) = ready()
        socket.dialog()
        settle()
        val read = store.state.value.read("t-1", KEY)!!
        store.pick(read.dialog!!.options[0], read)
        store.pick(read.dialog!!.options[1], read)

        val frame = socket.sentOf("answerAgent").single()
        assertEquals("pick", frame.string("action"))
        assertEquals("1", frame.string("option"))
        assertEquals("d-1", frame.string("dialog"))
        assertEquals(KEY, frame.string("key"))
        assertEquals(42L, frame.long("ts"))
        assertEquals(mapOf("t-1" to "1"), store.state.value.picking)

        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"${frame.string("reqId")}"}""")
        settle()
        assertEquals(emptyMap<String, String>(), store.state.value.picking)
        assertTrue(store.state.value.isAnswered(read))

        settleAlive(socket, 2_500)
        assertEquals("the dialog is read again", 1, socket.sentOf("agentDialog").size)
        socket.dialog(id = null)
        settleAlive(socket, 2_000)
        assertFalse(store.state.value.isAnswered(read))
        assertNull(store.state.value.errors["t-1"])
    }

    @Test
    fun `a dialog still up after the pick says the answer didn't get through`() = runTest {
        val (socket, store) = ready()
        socket.dialog()
        settle()
        val read = store.state.value.read("t-1", KEY)!!
        store.pick(read.dialog!!.options[0], read)
        val reqId = socket.sentOf("answerAgent").single().string("reqId")
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"$reqId"}""")
        settleAlive(socket, 2_500)
        socket.dialog()
        settleAlive(socket, 1_500)

        assertFalse(store.state.value.isAnswered(read))
        assertEquals(
            "The answer didn't reach the agent. Open the tab to check.",
            store.state.value.errors["t-1"]
        )
        socket.dialog(id = "d-2")
        settle()
        assertNull("a new question clears it", store.state.value.errors["t-1"])
    }

    @Test
    fun `a refused pick shows why and reads the dialog again`() = runTest {
        val (socket, store) = ready()
        socket.dialog()
        settle()
        val read = store.state.value.read("t-1", KEY)!!
        store.pick(read.dialog!!.options[0], read)
        val reqId = socket.sentOf("answerAgent").single().string("reqId")
        socket.receive(
            """{"t":"answerAgent","ok":false,"error":"This prompt was already answered.",""" +
                """"reqId":"$reqId"}"""
        )
        settle()
        assertEquals(emptyMap<String, String>(), store.state.value.picking)
        assertEquals("This prompt was already answered.", store.state.value.errors["t-1"])
        assertEquals(Haptic.Error, store.state.value.feedback?.haptic)
        assertFalse(store.state.value.isAnswered(read))
        assertEquals(1, socket.sentOf("agentDialog").size)
    }

    @Test
    fun `a pick the Mac never answers says it can't be reached`() = runTest {
        val (socket, store) = ready()
        socket.dialog()
        settle()
        val read = store.state.value.read("t-1", KEY)!!
        store.pick(AgentDialogOption("1", "Yes", "", typed = false), read)
        settleAlive(socket, 10_000)
        assertEquals(emptyMap<String, String>(), store.state.value.picking)
        assertEquals("Couldn't reach your Mac. Try again.", store.state.value.errors["t-1"])

        val reqId = socket.sentOf("answerAgent").single().string("reqId")!!
        assertFalse("a late reply is no longer this store's", store.applyAnswer(reqId, null))
    }

    @Test
    fun `replies to other answers leave the dialogs alone`() = runTest {
        val (socket, store) = ready()
        socket.receive("""{"t":"answerAgent","ok":false,"error":"Nope","reqId":"someone-else"}""")
        settle()
        assertEquals(AgentDialogState(), store.state.value)
    }

    private fun FakeSocket.form(id: String = "f-0", current: Int = 0) = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"$KEY","ts":42,""" +
            """"dialog":{"id":"$id","question":"Which layout?","details":[],"options":[""" +
            """{"key":"1","label":"Grid","description":"","typed":false},""" +
            """{"key":"2","label":"List","description":"","typed":false}],"tabs":[""" +
            listOf("Layout", "Color", "Submit").mapIndexed { i, label ->
                """{"label":"$label","done":${i == 2},"current":${i == current}}"""
            }.joinToString(",") +
            """],"preview":["a"],"note":""}}"""
    )

    private fun TestScope.formReady(): Pair<FakeSocket, AgentDialogStore> {
        val h = SessionHarness(this)
        val socket = h.connectReady(features = listOf("agentDialog", "agentDialogForm"))
        return socket to h.session.store()
    }

    @Test
    fun `a form action names its kind and reads the dialog again soon after`() = runTest {
        val (socket, store) = formReady()
        assertTrue(store.formAvailable)
        socket.form()
        settle()
        val read = store.state.value.read("t-1", KEY)!!
        store.act(AgentFormAction.Move(1), read)

        val frame = socket.sentOf("answerAgent").single()
        assertEquals("form", frame.string("action"))
        assertEquals("f-0", frame.string("dialog"))
        assertEquals("move", frame.obj("form")?.string("kind"))
        assertEquals(1, frame.obj("form")?.int("by"))
        assertTrue("a move picks nothing", store.state.value.picking.isEmpty())
        assertEquals(setOf("t-1"), store.state.value.acting)
        store.pick(read.dialog!!.options[0], read)
        store.act(AgentFormAction.Move(1), read)
        assertEquals("one at a time", 1, socket.sentOf("answerAgent").size)

        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"${frame.string("reqId")}"}""")
        settle(299)
        assertTrue(socket.sentOf("agentDialog").isEmpty())
        settle(1)
        assertEquals(1, socket.sentOf("agentDialog").size)
        assertFalse("it answered nothing", store.state.value.isAnswered(read))
        assertEquals("on its way until it's read", setOf("t-1"), store.state.value.acting)
        socket.form()
        settle()
        assertTrue(store.state.value.acting.isEmpty())
        settle(900)
        assertEquals("read once more, should it draw late", 2, socket.sentOf("agentDialog").size)
    }

    @Test
    fun `a pick before the form's Submit step reads the next question`() = runTest {
        val (socket, store) = formReady()
        socket.form()
        settle()
        val read = store.state.value.read("t-1", KEY)!!
        store.pick(read.dialog!!.options[1], read)
        val reqId = socket.sentOf("answerAgent").single().string("reqId")
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"$reqId"}""")
        settle(300)
        assertEquals(1, socket.sentOf("agentDialog").size)
        socket.form(id = "f-1", current = 1)
        settle()
        assertFalse(store.state.value.isAnswered(store.state.value.read("t-1", KEY)!!))
        assertEquals("f-1", store.state.value.read("t-1", KEY)?.dialog?.id)
    }

    @Test
    fun `cancelling a form answers it`() = runTest {
        val (socket, store) = formReady()
        socket.form(current = 2)
        settle()
        val read = store.state.value.read("t-1", KEY)!!
        store.act(AgentFormAction.Cancel, read)
        val reqId = socket.sentOf("answerAgent").single().string("reqId")
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"$reqId"}""")
        settle()
        assertTrue(store.state.value.isAnswered(read))
    }

    @Test
    fun `a refused form action says why`() = runTest {
        val (socket, store) = formReady()
        socket.form()
        settle()
        val read = store.state.value.read("t-1", KEY)!!
        store.act(AgentFormAction.Tab(7), read)
        val reqId = socket.sentOf("answerAgent").single().string("reqId")
        socket.receive(
            """{"t":"answerAgent","ok":false,"error":"That question isn't one the form has.",""" +
                """"reqId":"$reqId"}"""
        )
        settle()
        assertEquals("That question isn't one the form has.", store.state.value.errors["t-1"])
        assertEquals(1, socket.sentOf("agentDialog").size)
        assertTrue(store.state.value.acting.isEmpty())
    }

    @Test
    fun `a Mac without forms is sent no form action`() = runTest {
        val (socket, store) = ready()
        socket.form()
        settle()
        assertFalse(store.formAvailable)
        store.act(AgentFormAction.Step(1), store.state.value.read("t-1", KEY)!!)
        assertTrue(socket.sentOf("answerAgent").isEmpty())
    }

    private companion object {
        const val KEY = "claude_code_t-1"
    }
}
