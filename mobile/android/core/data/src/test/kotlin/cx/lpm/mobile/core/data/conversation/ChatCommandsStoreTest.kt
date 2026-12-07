package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.AgentStatusGroup
import cx.lpm.mobile.core.model.AgentStatusReply
import cx.lpm.mobile.core.model.AgentStatusRow
import cx.lpm.mobile.core.model.ChatCommand
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ChatCommandsStoreTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    @Test
    fun aCommandIsOpenedOnce() = runTest {
        val store: ChatCommandsStore = SessionHarness(this).session.store()
        store.ask(ChatCommand.Status, "t-1")
        assertNull(store.take("t-2"))
        assertEquals(ChatCommand.Status, store.take("t-1"))
        assertNull(store.take("t-1"))
    }

    @Test
    fun onlyAMacThatReadsTheStatusHasItAnsweredInTheChat() = runTest {
        val old = SessionHarness(this)
        old.connectReady(features = listOf(LpmClient.REWIND_AGENT_FEATURE))
        val oldStore: ChatCommandsStore = old.session.store()
        assertFalse(oldStore.answersInChat(ChatCommand.Status, "claude"))
        assertTrue(oldStore.answersInChat(ChatCommand.Rewind, "claude"))
        assertFalse(oldStore.answersInChat(ChatCommand.Rewind, "codex"))

        val h = SessionHarness(this)
        h.connectReady(features = listOf(LpmClient.AGENT_STATUS_FEATURE))
        val store: ChatCommandsStore = h.session.store()
        assertTrue(store.answersInChat(ChatCommand.Status, "claude"))
        assertFalse(store.answersInChat(ChatCommand.Status, "codex"))
    }

    @Test
    fun theStatusIsAskedOfTheMacAndItsReplyMatched() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady(features = listOf(LpmClient.AGENT_STATUS_FEATURE))
        val store: ChatCommandsStore = h.session.store()
        val reply = async { store.readStatus("t-1", "api") }
        settle()

        val frame = live.sentOf("agentStatus").single()
        assertEquals("api", frame.string("project"))
        assertEquals("t-1", frame.string("terminalId"))
        live.receive("""{"t":"agentStatus","ok":true,"reqId":"someone-else","groups":[]}""")
        live.receive(
            """{"t":"agentStatus","ok":true,"reqId":"${frame.string("reqId")}",""" +
                """"groups":[{"rows":[{"label":"Version","value":"2.1.337"}]}]}"""
        )
        settle()
        assertEquals(
            AgentStatusReply.Read(
                listOf(AgentStatusGroup(rows = listOf(AgentStatusRow("Version", "2.1.337"))))
            ),
            reply.await()
        )
    }

    @Test
    fun aMacThatNeverAnswersTimesOut() = runTest {
        val h = SessionHarness(this)
        h.connectReady(features = listOf(LpmClient.AGENT_STATUS_FEATURE))
        val store: ChatCommandsStore = h.session.store()
        val reply = async { store.readStatus("t-1", "api") }
        settle(20_001)
        assertEquals(AgentStatusReply.Failed("The Mac didn't answer in time."), reply.await())
    }
}
