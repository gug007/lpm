package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** An MCP server's form filled in from the card (PROTOCOL.md, An MCP server's form). */
@OptIn(ExperimentalCoroutinesApi::class)
class AgentDialogMcpFormStoreTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun TestScope.ready(
        features: List<String> = listOf("agentDialog", "agentDialogMcpForm")
    ): Pair<FakeSocket, AgentDialogStore> {
        val h = SessionHarness(this)
        return h.connectReady(features = features) to h.session.store()
    }

    private fun FakeSocket.order(name: String = "", id: String = "f-1") = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"$KEY","ts":42,""" +
            """"dialog":{"id":"$id","question":"Fill in your order details","details":[],""" +
            """"options":[],"mcpForm":{"server":"asker","message":"Fill in your order details",""" +
            """"above":0,"below":0,"fields":[{"label":"Name","required":true,"value":"$name",""" +
            """"current":true,"kind":"text","description":"Who the order is for"},""" +
            """{"label":"Size","required":true,"value":"","current":false}]}}}"""
    )

    private fun AgentDialogStore.read() = state.value.read("t-1", KEY)!!

    @Test
    fun `words written go first, and the move after them once the form shows them`() = runTest {
        val (socket, store) = ready()
        assertTrue(store.mcpFormAvailable)
        socket.order()
        settle()
        store.act(McpFormAction.Field(1), store.read(), first = McpFormAction.Text("Ada"))
        store.act(McpFormAction.Accept, store.read())

        val text = socket.sentOf("answerAgent").single()
        assertEquals("mcpForm", text.string("action"))
        assertEquals("f-1", text.string("dialog"))
        assertEquals("text", text.obj("mcpForm")?.string("kind"))
        assertEquals("Ada", text.obj("mcpForm")?.string("text"))
        assertEquals(setOf("t-1"), store.state.value.acting)

        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"${text.string("reqId")}"}""")
        settle()
        socket.order(name = "Ada")
        settle()
        val move = socket.sentOf("answerAgent").last()
        assertEquals("field", move.obj("mcpForm")?.string("kind"))
        assertEquals(1, move.obj("mcpForm")?.int("to"))
        assertEquals(2, socket.sentOf("answerAgent").size)
    }

    @Test
    fun `a refused action drops the one waiting behind it`() = runTest {
        val (socket, store) = ready()
        socket.order()
        settle()
        store.act(McpFormAction.Accept, store.read(), first = McpFormAction.Text("Ada"))
        val text = socket.sentOf("answerAgent").single()
        socket.receive(
            """{"t":"answerAgent","ok":false,"error":"The form changed on screen. Look again.",""" +
                """"reqId":"${text.string("reqId")}"}"""
        )
        settle()
        assertEquals("The form changed on screen. Look again.", store.state.value.errors["t-1"])
        socket.order(name = "Ada")
        settle()
        assertEquals(1, socket.sentOf("answerAgent").size)
    }

    @Test
    fun `accept ends the form, and a yes or no goes as words`() = runTest {
        val (socket, store) = ready()
        socket.order(name = "Ada")
        settle()
        store.act(McpFormAction.Toggle(false), store.read())
        val toggle = socket.sentOf("answerAgent").single()
        assertEquals("No", toggle.obj("mcpForm")?.string("to"))
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"${toggle.string("reqId")}"}""")
        settle()
        socket.order(name = "Ada")
        settle()

        store.act(McpFormAction.Accept, store.read())
        val accept = socket.sentOf("answerAgent").last()
        assertEquals("accept", accept.obj("mcpForm")?.string("kind"))
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"${accept.string("reqId")}"}""")
        settle()
        // The agent keeps up a form it can't take, so it isn't answered while still up.
        assertFalse(store.state.value.isAnswered(store.read()))
        assertTrue("t-1" in store.state.value.acting)
        socket.order()
        settle()
        assertFalse("t-1" in store.state.value.acting)
    }

    @Test
    fun `a declined form is answered`() = runTest {
        val (socket, store) = ready()
        socket.order()
        settle()
        store.act(McpFormAction.Decline, store.read())
        val decline = socket.sentOf("answerAgent").last()
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"${decline.string("reqId")}"}""")
        settle()
        assertTrue(store.state.value.isAnswered(store.read()))
        assertFalse("t-1" in store.state.value.acting)
    }

    @Test
    fun `a Mac without agentDialogMcpForm is sent nothing`() = runTest {
        val (socket, store) = ready(features = listOf("agentDialog"))
        assertFalse(store.mcpFormAvailable)
        socket.order()
        settle()
        store.act(McpFormAction.Accept, store.read())
        assertTrue(socket.sentOf("answerAgent").isEmpty())
    }

    private companion object {
        const val KEY = "claude_code_t-1"
    }
}
