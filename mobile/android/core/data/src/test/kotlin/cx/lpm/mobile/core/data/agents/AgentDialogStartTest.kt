package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * What an agent asks before it starts, read for its empty chat and picked from it
 * (PROTOCOL.md, Before the agent starts). iOS `AgentDialogStartTests`.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class AgentDialogStartTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun TestScope.ready(
        features: List<String> = listOf("agentDialog", "agentDialogStart")
    ): Pair<FakeSocket, AgentDialogStore> {
        val h = SessionHarness(this)
        return h.connectReady(features = features) to h.session.store()
    }

    private fun FakeSocket.drew() = receive("""{"t":"o","id":"t-1","d":"x"}""")

    private fun FakeSocket.shows(dialog: String) =
        receive("""{"t":"agentDialog","project":"api","terminalId":"t-1","dialog":$dialog}""")

    private val trust =
        """{"id":"d-1","question":"Accessing workspace:","details":["/Users/dev/api"],""" +
            """"options":[{"key":"1","label":"No, exit","description":"","typed":false},""" +
            """{"key":"2","label":"Yes, I trust this folder","description":"",""" +
            """"typed":false,"selected":true}]}"""

    private fun TestScope.pickTrust(socket: FakeSocket, store: AgentDialogStore) {
        socket.shows(trust)
        settle()
        val read = store.state.value.read("t-1", "")!!
        store.pick(read.dialog!!.options[1], read)
        val reqId = socket.sentOf("answerAgent").single().string("reqId")
        socket.receive("""{"t":"answerAgent","ok":true,"reqId":"$reqId"}""")
        settle()
    }

    @Test
    fun `an empty chat reads the screen as it shows and again once the terminal draws`() = runTest {
        val (socket, store) = ready()
        assertTrue(store.startAvailable)
        val follow = launch { store.followStart("api", "t-1") }
        settle()
        assertEquals(true, socket.sentOf("agentDialog").single().bool("start"))

        socket.drew()
        socket.drew()
        settle(500)
        assertEquals(2, socket.sentOf("agentDialog").size)
        assertEquals(true, socket.sentOf("agentDialog").last().bool("start"))

        follow.cancel()
        settle()
        socket.drew()
        settle(500)
        assertEquals(2, socket.sentOf("agentDialog").size)
    }

    @Test
    fun `a question asked beside the message box holds no message`() = runTest {
        val (socket, store) = ready()
        val follow = launch { store.followStart("api", "t-1") }
        settle()
        assertEquals(true, socket.sentOf("agentDialog").single().bool("aside"))
        socket.shows(trust)
        settle()
        assertEquals("d-1", store.asksBeforeStart("t-1")?.dialog?.id)

        socket.shows(
            """{"id":"d-2","question":"Allow example.org in the sandbox?","details":[],""" +
                """"aside":true,"options":[""" +
                """{"key":"1","label":"This session","description":"","typed":false},""" +
                """{"key":"2","label":"Deny","description":"","typed":false}]}"""
        )
        settle()
        assertEquals("d-2", store.state.value.read("t-1", "")?.dialog?.id)
        assertNull(store.asksBeforeStart("t-1"))
        follow.cancel()
    }

    @Test
    fun `the question is picked with start in place of a report`() = runTest {
        val (socket, store) = ready()
        socket.shows(trust)
        settle()
        val read = store.state.value.read("t-1", "")!!
        store.pick(read.dialog!!.options[1], read)

        val pick = socket.sentOf("answerAgent").single()
        assertEquals(true, pick.bool("start"))
        assertNull(pick.string("key"))
        assertEquals("2", pick.string("option"))
        assertEquals("d-1", pick.string("dialog"))
    }

    @Test
    fun `a Mac that can't read it isn't asked`() = runTest {
        val (socket, store) = ready(features = listOf("agentDialog"))
        val follow = launch { store.followStart("api", "t-1") }
        settle()
        socket.drew()
        settle(500)
        assertTrue(socket.sentOf("agentDialog").isEmpty())
        follow.cancel()
    }

    @Test
    fun `a pick stays sent while the question shows, and says when it did nothing`() = runTest {
        val (socket, store) = ready()
        val follow = launch { store.followStart("api", "t-1") }
        settle()
        pickTrust(socket, store)

        socket.shows(trust)
        settle()
        assertEquals("d-1", store.state.value.answered["t-1"]?.id)
        settle(4_500)
        assertNull(store.state.value.answered["t-1"])
        assertEquals(
            "The answer didn't reach the agent. Open the tab to check.",
            store.state.value.errors["t-1"]
        )
        follow.cancel()
    }

    @Test
    fun `a pick is done once the question goes`() = runTest {
        val (socket, store) = ready()
        val follow = launch { store.followStart("api", "t-1") }
        settle()
        pickTrust(socket, store)
        socket.shows("null")
        settle()
        assertNull(store.state.value.answered["t-1"])
        settle(4_500)
        assertNull(store.state.value.errors["t-1"])
        follow.cancel()
    }

    @Test
    fun `the chat is read while any view of it stays and when the screen comes back`() = runTest {
        val (socket, store) = ready()
        val first = launch { store.followStart("api", "t-1") }
        val second = launch { store.followStart("api", "t-1") }
        settle()
        first.cancel()
        settle()
        val asked = socket.sentOf("agentDialog").size
        socket.receive("""{"t":"seed","id":"t-1","data":"screen"}""")
        settle(500)
        assertEquals(asked + 1, socket.sentOf("agentDialog").size)
        second.cancel()
        settle()
        socket.drew()
        settle(500)
        assertEquals(asked + 1, socket.sentOf("agentDialog").size)
    }
}
