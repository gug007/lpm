package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.data.testing.settleAlive
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.obj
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
 * A question on screen while the link comes and goes: only an answer the card still
 * stands by reaches the agent.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class AgentDialogOfflineStoreTest {
    private inner class Phone(private val test: TestScope) {
        val h = SessionHarness(test)
        var socket = h.connectReady(features = FEATURES)
        val store: AgentDialogStore = h.session.store()

        val read: AgentDialogRead get() = store.state.value.reads.getValue("t-1")

        fun settle(millis: Long = 0) {
            test.testScheduler.advanceTimeBy(millis)
            test.testScheduler.runCurrent()
        }

        fun drop() {
            socket.fail()
            settle()
        }

        fun reconnect() {
            val dropped = socket
            while (h.transport.last.let { it === dropped || it.closed }) settle(250)
            socket = h.transport.last
            socket.open()
            settle()
            socket.receive(
                """{"t":"ready","serverId":"srv-1","serverName":"Studio Mac","features":[""" +
                    FEATURES.joinToString(",") { "\"$it\"" } + "]}"
            )
            settle()
        }

        fun pick(key: String) = store.pick(read.dialog!!.options.first { it.key == key }, read)
    }

    private fun FakeSocket.asks(id: String = "d-1") = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"k","ts":42,""" +
            """"dialog":{"id":"$id","question":"Run npm run build?","details":[],"options":[""" +
            """{"key":"1","label":"Yes","description":"","typed":false,"selected":true},""" +
            """{"key":"2","label":"No","description":"","typed":false},""" +
            """{"key":"3","label":"Type something.","description":"","typed":true,""" +
            """"input":true,"text":""}],"tabs":[{"label":"Color","done":false,"current":true},""" +
            """{"label":"Submit","done":true}]}}"""
    )

    private fun phone(test: TestScope) = Phone(test).apply {
        socket.asks()
        settle()
    }

    @Test
    fun `an answer the card called failed is never sent, and the one given after it is`() =
        runTest {
            val phone = phone(this)
            phone.drop()
            phone.pick("1")
            phone.settle(10_000)
            assertEquals(
                "Couldn't reach your Mac. Try again.",
                phone.store.state.value.errors["t-1"]
            )
            phone.pick("2")
            phone.reconnect()
            assertEquals(
                listOf("2"),
                phone.socket.sentOf("answerAgent").map { it.string("option") }
            )
        }

    @Test
    fun `a failed answer with nothing after it, a form step and words are taken back too`() =
        runTest {
            val phone = phone(this)
            phone.drop()
            phone.pick("1")
            phone.settle(10_000)
            phone.store.act(AgentFormAction.Step(1), phone.read)
            phone.settle(10_000)
            var said: WriteOutcome? = null
            val box = phone.read.dialog!!.options.last()
            phone.store.write(box, "Teal", approve = false, phone.read) { said = it }
            phone.settle(10_000)
            assertTrue(said is WriteOutcome.Unreached)
            phone.reconnect()
            assertTrue(phone.socket.sentOf("answerAgent").isEmpty())
        }

    @Test
    fun `an answer given as the link drops still goes once it's back in time`() = runTest {
        val phone = phone(this)
        phone.drop()
        phone.pick("1")
        phone.reconnect()
        assertEquals("1", phone.socket.sentOf("answerAgent").single().string("option"))
        assertNull(phone.store.state.value.errors["t-1"])
    }

    @Test
    fun `a question on screen isn't read while the link is down, and at once when it's back`() =
        runTest {
            val phone = phone(this)
            val follow = launch { phone.store.follow("api", "t-1", "k") }
            phone.settle(1_000)
            phone.drop()
            phone.settle(100_000)
            assertNull("no alert of a full queue", phone.h.session.alerts.alerts.value.actionError)
            phone.reconnect()
            assertTrue(phone.socket.sentOf("agentDialog").isNotEmpty())
            phone.pick("2")
            assertEquals("2", phone.socket.sentOf("answerAgent").single().string("option"))
            follow.cancel()
        }

    @Test
    fun `a question that came on screen offline is read once the link is back`() = runTest {
        val phone = phone(this)
        phone.drop()
        val follow = launch { phone.store.follow("api", "t-1", "k") }
        phone.settle(30_000)
        phone.reconnect()
        assertEquals(1, phone.socket.sentOf("agentDialog").size)
        follow.cancel()
    }

    @Test
    fun `a drop right after a form step leaves the card to answer`() = runTest {
        val phone = phone(this)
        phone.store.act(AgentFormAction.Step(1), phone.read)
        val reqId = phone.socket.sentOf("answerAgent").single().string("reqId")
        phone.socket.receive("""{"t":"answerAgent","ok":true,"reqId":"$reqId"}""")
        phone.settle()
        assertTrue("t-1" in phone.store.state.value.acting)
        phone.drop()
        phone.reconnect()
        phone.settle(2_000)
        assertTrue(phone.store.state.value.acting.isEmpty())
        phone.store.act(AgentFormAction.Step(1), phone.read)
        assertEquals(
            "step",
            phone.socket.sentOf("answerAgent").single().obj("form")?.string("kind")
        )
    }

    @Test
    fun `an answer cut off by a drop says so, and can be given again`() = runTest {
        val phone = phone(this)
        phone.pick("1")
        assertEquals(mapOf("t-1" to "1"), phone.store.state.value.picking)
        phone.drop()
        assertTrue(phone.store.state.value.picking.isEmpty())
        assertEquals("Couldn't reach your Mac. Try again.", phone.store.state.value.errors["t-1"])
        phone.reconnect()
        assertTrue(phone.socket.sentOf("answerAgent").isEmpty())
        settleAlive(phone.socket, 1_000)
        phone.pick("2")
        assertEquals("2", phone.socket.sentOf("answerAgent").single().string("option"))
    }

    private companion object {
        val FEATURES = listOf("agentDialog", "answerAgent", "agentDialogForm", "agentDialogInput")
    }
}
