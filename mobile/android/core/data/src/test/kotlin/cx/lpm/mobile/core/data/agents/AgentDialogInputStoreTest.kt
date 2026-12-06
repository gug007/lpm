package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.amendBox
import cx.lpm.mobile.core.model.amendBoxes
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Answers written in a dialog's text boxes (PROTOCOL.md, Answering in words). */
@OptIn(ExperimentalCoroutinesApi::class)
class AgentDialogInputStoreTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun TestScope.ready(
        features: List<String> = listOf("agentDialog", "agentDialogInput")
    ): Pair<FakeSocket, AgentDialogStore> {
        val h = SessionHarness(this)
        return h.connectReady(features = features) to h.session.store()
    }

    private fun FakeSocket.plan(id: String = "d-1") = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"$KEY","ts":42,""" +
            """"dialog":{"id":"$id","question":"Ready to code?","details":[],"options":[""" +
            """{"key":"1","label":"Yes","description":"","typed":false},""" +
            """{"key":"2","label":"Tell Claude what to change","description":"","typed":true,""" +
            """"input":true,"text":"","approves":true},""" +
            """{"key":"3","label":"Type something.","description":"","typed":true,""" +
            """"input":true,"text":""},""" +
            """{"key":"4","label":"Chat about this","description":"","typed":true,"chat":true}]}}"""
    )

    private fun FakeSocket.colors(id: String = "c-0", own: Boolean = false) = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"$KEY","ts":42,""" +
            """"dialog":{"id":"$id","question":"Which colors?","details":[],"options":[""" +
            """{"key":"1","label":"Red","description":"","typed":false,"checked":false},""" +
            """{"key":"2","label":"Type something.","description":"","typed":true,""" +
            """"checked":$own,"input":true,"text":"${if (own) "Teal" else ""}"}],""" +
            """"submit":{"key":"\t","label":"Submit","description":"","typed":false}}}"""
    )

    private fun FakeSocket.prompt() = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"$KEY","ts":42,""" +
            """"dialog":{"id":"p-1","question":"Do you want to proceed?","details":[],""" +
            """"options":[{"key":"1","label":"Yes","description":"","typed":false,""" +
            """"selected":true,"amends":true},""" +
            """{"key":"2","label":"No","description":"","typed":false,"amends":true}]}}"""
    )

    private fun AgentDialogStore.read() = state.value.read("t-1", KEY)!!

    private fun AgentDialogStore.option(key: String) = read().dialog!!.options.first {
        it.key == key
    }

    @Test
    fun `a written answer names its box and text, then waits for the agent to move on`() = runTest {
        val (socket, store) = ready()
        assertTrue(store.inputAvailable)
        socket.plan()
        settle()
        store.write(store.option("3"), "Use the green one", approve = false, read = store.read())
        store.write(store.option("3"), "Twice", approve = false, read = store.read())

        val frame = socket.sentOf("answerAgent").single()
        assertEquals("input", frame.string("action"))
        assertEquals("3", frame.string("option"))
        assertEquals("d-1", frame.string("dialog"))
        assertEquals("Use the green one", frame.string("text"))
        assertNull(frame.bool("approve"))
        assertEquals(mapOf("t-1" to "3"), store.state.value.picking)

        val reqId = frame.string("reqId")!!
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"$reqId"}""")
        settle()
        assertTrue(store.state.value.picking.isEmpty())
        assertTrue(store.state.value.isAnswered(store.read()))
        assertEquals(mapOf("t-1" to reqId), store.state.value.written)
    }

    @Test
    fun `approving goes only with a box that approves`() = runTest {
        val (socket, store) = ready()
        socket.plan()
        settle()
        store.write(store.option("3"), "Keep the tests", approve = true, read = store.read())
        val plain = socket.sentOf("answerAgent").single()
        assertNull(plain.bool("approve"))
        socket.receive(
            """{"t":"answerAgent","ok":false,"error":"Nope","reqId":"${plain.string("reqId")}"}"""
        )
        settle()

        store.write(store.option("2"), "Keep the tests", approve = true, read = store.read())
        assertEquals(true, socket.sentOf("answerAgent").last().bool("approve"))
    }

    @Test
    fun `only a box takes text, and only with some written`() = runTest {
        val (socket, store) = ready()
        socket.plan()
        settle()
        store.write(store.option("1"), "Yes please", approve = false, read = store.read())
        store.write(store.option("4"), "Let's talk", approve = false, read = store.read())
        store.write(store.option("3"), "  ", approve = false, read = store.read())
        assertTrue(socket.sentOf("answerAgent").isEmpty())
        assertTrue(store.state.value.picking.isEmpty())
    }

    @Test
    fun `a Mac without agentDialogInput is sent no written answer`() = runTest {
        val (socket, store) = ready(features = listOf("agentDialog"))
        assertFalse(store.inputAvailable)
        socket.plan()
        settle()
        store.write(store.option("3"), "Use tabs", approve = false, read = store.read())
        assertTrue(socket.sentOf("answerAgent").isEmpty())
    }

    @Test
    fun `a box in a pick-many question ticks and reads the dialog again`() = runTest {
        val (socket, store) = ready()
        socket.colors()
        settle()
        val read = store.read()
        store.write(store.option("2"), "Teal", approve = false, read = read)
        val reqId = socket.sentOf("answerAgent").single().string("reqId")!!
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"$reqId"}""")
        settle()
        assertFalse("the question stays open", store.state.value.isAnswered(read))
        assertTrue(store.state.value.picking.isEmpty())
        assertEquals("on its way until it's read", setOf("t-1"), store.state.value.acting)
        assertEquals(mapOf("t-1" to reqId), store.state.value.written)

        settle(300)
        assertEquals(1, socket.sentOf("agentDialog").size)
        socket.colors(id = "c-1", own = true)
        settle()
        assertTrue(store.state.value.acting.isEmpty())
        assertEquals("Teal", store.option("2").text)
        settle(900)
        assertEquals("read once more, should it draw late", 2, socket.sentOf("agentDialog").size)
        assertNull(store.state.value.errors["t-1"])
    }

    @Test
    fun `an empty answer clears a pick-many box`() = runTest {
        val (socket, store) = ready()
        socket.colors(own = true)
        settle()
        store.write(store.option("2"), "", approve = false, read = store.read())
        assertEquals("", socket.sentOf("answerAgent").single().string("text"))
    }

    @Test
    fun `a refused written answer says why and closes nothing`() = runTest {
        val (socket, store) = ready()
        socket.plan()
        settle()
        store.write(store.option("3"), "Use tabs", approve = false, read = store.read())
        val reqId = socket.sentOf("answerAgent").single().string("reqId")
        socket.receive(
            """{"t":"answerAgent","ok":false,"error":"Write an answer first.","reqId":"$reqId"}"""
        )
        settle()
        assertEquals("Write an answer first.", store.state.value.errors["t-1"])
        assertTrue(store.state.value.written.isEmpty())
        assertTrue(store.state.value.picking.isEmpty())
        assertFalse(store.state.value.isAnswered(store.read()))
    }

    @Test
    fun `whoever wrote the answer hears the Mac's word`() = runTest {
        val (socket, store) = ready()
        socket.plan()
        settle()
        val heard = mutableListOf<WriteOutcome>()
        assertTrue(store.write(store.option("3"), "Green", false, store.read()) { heard += it })
        assertFalse(
            "one answer at a time",
            store.write(store.option("3"), "Twice", false, store.read()) { heard += it }
        )
        val refused = socket.sentOf("answerAgent").single().string("reqId")
        socket.receive(
            """{"t":"answerAgent","ok":false,"error":"Not now.","reqId":"$refused"}"""
        )
        settle()
        assertEquals(listOf(WriteOutcome.Refused("Not now.")), heard)

        assertTrue(store.write(store.option("3"), "Green", false, store.read()) { heard += it })
        val taken = socket.sentOf("answerAgent").last().string("reqId")
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"$taken"}""")
        settle()
        assertEquals(listOf(WriteOutcome.Refused("Not now."), WriteOutcome.Taken), heard)
    }

    @Test
    fun `an answer the Mac never takes says it couldn't reach it`() = runTest {
        val (socket, store) = ready()
        socket.plan()
        settle()
        val heard = mutableListOf<WriteOutcome>()
        store.write(store.option("3"), "Green", false, store.read()) { heard += it }
        settle(10_001)
        assertEquals(listOf(WriteOutcome.Unreached("Couldn't reach your Mac. Try again.")), heard)
        assertFalse(
            "nothing to send",
            store.write(store.option("1"), "Yes", false, store.read()) { heard += it }
        )
        assertEquals(1, socket.sentOf("answerAgent").size)
    }

    @Test
    fun `words with a permission prompt's no name the no, and never approve`() = runTest {
        val (socket, store) = ready(features = listOf("agentDialog") + AMEND_FEATURES)
        assertTrue(store.amendAvailable)
        socket.prompt()
        settle()
        val no = store.read().dialog!!.amendBoxes("Claude").last()
        assertFalse(
            "the no itself takes no text",
            store.write(store.option("2"), "x", approve = false, read = store.read())
        )
        assertTrue(store.write(no, "Run the linter first", approve = true, read = store.read()))
        val frame = socket.sentOf("answerAgent").single()
        assertEquals("input", frame.string("action"))
        assertEquals("2", frame.string("option"))
        assertEquals("p-1", frame.string("dialog"))
        assertEquals("Run the linter first", frame.string("text"))
        assertNull(frame.bool("approve"))
    }

    @Test
    fun `a Mac without agentDialogAmend is sent no words with a yes or no`() = runTest {
        val (socket, store) = ready()
        assertFalse(store.amendAvailable)
        socket.prompt()
        settle()
        val yes = store.read().dialog!!.options.first().amendBox("Claude")
        assertFalse(store.write(yes, "Then run the tests", approve = false, read = store.read()))
        assertTrue(socket.sentOf("answerAgent").isEmpty())
    }

    private companion object {
        const val KEY = "claude_code_t-1"
        val AMEND_FEATURES = listOf("agentDialogInput", "agentDialogAmend")
    }
}
