package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * A waiting card's question read again as the terminal draws: one answered on the Mac,
 * or the next asked in the same wait, comes with no report of its own.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class AgentDialogWaitTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun TestScope.ready(): Pair<FakeSocket, AgentDialogStore> =
        harness().let { (socket, h) ->
            socket to h.session.store()
        }

    private fun TestScope.harness(): Pair<FakeSocket, SessionHarness> {
        val h = SessionHarness(this)
        return h.connectReady(features = listOf("agentDialog")) to h
    }

    private fun FakeSocket.drew() = receive("""{"t":"o","id":"t-1","d":"x"}""")

    private fun FakeSocket.asks() = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"k","dialog":""" +
            """{"id":"d-1","question":"Which port?","details":[],"options":[""" +
            """{"key":"1","label":"3000","description":"","typed":false,"selected":true},""" +
            """{"key":"2","label":"8080","description":"","typed":false}]}}"""
    )

    private fun FakeSocket.asked() = sentOf("agentDialog").size

    @Test
    fun `a waiting card reads the screen again, at most once a second, while the terminal draws`() =
        runTest {
            val (socket, store) = ready()
            val follow = launch { store.follow("api", "t-1", "k") }
            settle()
            socket.asks()
            settle(1_000)
            val before = socket.asked()
            socket.drew()
            socket.drew()
            settle(999)
            assertEquals(before, socket.asked())
            settle(1)
            assertEquals(before + 1, socket.asked())

            follow.cancel()
            settle()
            socket.drew()
            settle(1_000)
            assertEquals(before + 1, socket.asked())
        }

    @Test
    fun `a card whose terminal isn't streamed is read every few seconds, unless it drew`() =
        runTest {
            val (socket, store) = ready()
            val follow = launch { store.follow("api", "t-1", "k") }
            settle()
            socket.asks()
            settle(1_000)
            val before = socket.asked()
            settle(2_999)
            assertEquals(before, socket.asked())
            settle(1)
            assertEquals(before + 1, socket.asked())
            settle(3_000)
            assertEquals(before + 2, socket.asked())

            socket.drew()
            settle(1_000)
            assertEquals(before + 3, socket.asked())
            settle(2_000)
            assertEquals(before + 3, socket.asked())
            follow.cancel()
        }

    @Test
    fun `nothing is read again while a pick is on its way`() = runTest {
        val (socket, store) = ready()
        val follow = launch { store.follow("api", "t-1", "k") }
        settle()
        socket.asks()
        settle(1_000)
        val read = store.state.value.read("t-1", "k")!!
        store.pick(read.dialog!!.options[1], read)
        val before = socket.asked()
        socket.drew()
        settle(1_000)
        assertEquals(before, socket.asked())
        follow.cancel()
    }

    @Test
    fun `two cards of one tab read it once, and only one of them reads first`() = runTest {
        val (socket, store) = ready()
        val first = launch { store.follow("api", "t-1", "k") }
        val second = launch { store.follow("api", "t-1", "k") }
        settle()
        assertEquals(1, socket.asked())
        socket.asks()
        settle(1_000)
        val before = socket.asked()
        settle(9_000)
        assertEquals(before + 3, socket.asked())

        first.cancel()
        settle(3_000)
        assertEquals(before + 4, socket.asked())
        second.cancel()
    }

    @Test
    fun `nothing is read while the app is away, and it's read at once on return`() = runTest {
        val (socket, h) = harness()
        val store = h.session.store<AgentDialogStore>()
        val follow = launch { store.follow("api", "t-1", "k") }
        settle()
        socket.asks()
        settle(1_000)
        h.session.setInForeground(false)
        val before = socket.asked()
        socket.drew()
        settle(9_000)
        assertEquals(before, socket.asked())

        h.session.setInForeground(true)
        settle()
        assertEquals(before + 1, socket.asked())
        settle(3_000)
        assertEquals(before + 2, socket.asked())
        follow.cancel()
    }

    @Test
    fun `the first reads wait for the app to come back`() = runTest {
        val (socket, h) = harness()
        val store = h.session.store<AgentDialogStore>()
        h.session.setInForeground(false)
        val follow = launch { store.follow("api", "t-1", "k") }
        settle(9_000)
        assertEquals(0, socket.asked())
        h.session.setInForeground(true)
        settle()
        assertEquals(1, socket.asked())
        follow.cancel()
    }
}
