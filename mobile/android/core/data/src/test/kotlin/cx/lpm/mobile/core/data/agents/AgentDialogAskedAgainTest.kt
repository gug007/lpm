package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.data.testing.settleAlive
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same question asked again, which reads the same but comes with a report of its own. */
@OptIn(ExperimentalCoroutinesApi::class)
class AgentDialogAskedAgainTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun TestScope.ready(): Pair<FakeSocket, AgentDialogStore> {
        val h = SessionHarness(this)
        return h.connectReady(features = listOf("agentDialog", "answerAgent")) to h.session.store()
    }

    private fun FakeSocket.asks(ts: Long, boxes: Boolean = false) = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"k","ts":$ts,""" +
            """"dialog":{"id":"d-1","question":"Run the tests?","details":[],"options":[""" +
            """{"key":"1","label":"Yes"${if (boxes) ""","checked":false""" else ""}},""" +
            """{"key":"2","label":"No"${if (boxes) ""","checked":false""" else ""}}]""" +
            (if (boxes) ""","submit":{"key":"\t","label":"Submit"}""" else "") + "}}"
    )

    private fun AgentDialogStore.read() = state.value.reads.getValue("t-1")

    private fun AgentDialogStore.tap(key: String) = read().let { read ->
        pick(read.dialog!!.options.first { it.key == key }, read)
    }

    private fun FakeSocket.took() {
        val reqId = sentOf("answerAgent").last().string("reqId")
        receive("""{"t":"answerAgent","ok":true,"reqId":"$reqId"}""")
    }

    @Test
    fun `it opens to be answered, and nothing says the answer was lost`() = runTest {
        val (socket, store) = ready()
        socket.asks(ts = 100)
        settle()
        store.tap("1")
        socket.took()
        settle()
        assertTrue(store.state.value.isAnswered(store.read()))

        socket.asks(ts = 1_000)
        settle()
        assertFalse(store.state.value.isAnswered(store.read()))
        settleAlive(socket, 5_000)
        assertNull(store.state.value.errors["t-1"])
        store.tap("2")
        assertEquals(
            listOf("1", "2"),
            socket.sentOf("answerAgent").map {
                it.string("option")
            }
        )
    }

    @Test
    fun `it doesn't take the boxes ticked in the one before`() = runTest {
        val (socket, store) = ready()
        socket.asks(ts = 100, boxes = true)
        settle()
        store.tap("1")
        store.tap("2")
        socket.took()
        settle()
        socket.asks(ts = 1_000, boxes = true)
        settle()
        assertEquals(1, socket.sentOf("answerAgent").size)
        assertNull(store.state.value.ticks["t-1"])
    }

    @Test
    fun `the one answered still on screen is still said to be stuck`() = runTest {
        val (socket, store) = ready()
        socket.asks(ts = 100)
        settle()
        store.tap("1")
        socket.took()
        settle()
        socket.asks(ts = 100)
        settle()
        assertTrue(store.state.value.isAnswered(store.read()))
        settleAlive(socket, 5_000)
        assertEquals(
            "The answer didn't reach the agent. Open the tab to check.",
            store.state.value.errors["t-1"]
        )
    }
}
