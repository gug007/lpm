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
    fun `the question is picked with start in place of a report`() = runTest {
        val (socket, store) = ready()
        socket.receive(
            """{"t":"agentDialog","project":"api","terminalId":"t-1","dialog":{"id":"d-1",""" +
                """"question":"Accessing workspace:","details":["/Users/dev/api"],"options":[""" +
                """{"key":"1","label":"No, exit","description":"","typed":false},""" +
                """{"key":"2","label":"Yes, I trust this folder","description":"",""" +
                """"typed":false,"selected":true}]}}"""
        )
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
}
