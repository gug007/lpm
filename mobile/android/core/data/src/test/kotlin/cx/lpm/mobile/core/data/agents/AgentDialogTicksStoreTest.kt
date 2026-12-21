package cx.lpm.mobile.core.data.agents

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Boxes ticked faster than the Mac answers. */
@OptIn(ExperimentalCoroutinesApi::class)
class AgentDialogTicksStoreTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun TestScope.ready(): Pair<FakeSocket, AgentDialogStore> {
        val h = SessionHarness(this)
        return h.connectReady(features = listOf("agentDialog")) to h.session.store()
    }

    private fun FakeSocket.pages(vararg ticked: String) = receive(
        """{"t":"agentDialog","project":"api","terminalId":"t-1","key":"$KEY","ts":42,""" +
            """"dialog":{"id":"d-${ticked.joinToString("")}","question":"Which pages?",""" +
            """"details":[],"options":[""" +
            listOf("1", "2", "3").joinToString(",") {
                """{"key":"$it","label":"Page $it","checked":${it in ticked}}"""
            } + """],"submit":{"key":"\t","label":"Submit"}}}"""
    )

    private fun FakeSocket.picks() = sentOf("answerAgent").map { it.string("option") }

    private fun FakeSocket.took(error: String? = null) {
        val reqId = sentOf("answerAgent").last().string("reqId")
        val end = if (error == null) """"ok":true""" else """"ok":false,"error":"$error""""
        receive("""{"t":"answerAgent","reqId":"$reqId",$end}""")
    }

    private fun AgentDialogStore.tap(key: String) {
        val read = state.value.read("t-1", KEY)!!
        val dialog = read.dialog!!
        pick((dialog.options + dialog.submit!!).first { it.key == key }, read)
    }

    private fun AgentDialogStore.shown() = state.value.let { s ->
        s.read("t-1", KEY)!!.dialog!!.options.map { s.ticks["t-1"]?.shown(it) ?: it.checked }
    }

    @Test
    fun `each goes once the one before is on the Mac's screen, and Submit last`() = runTest {
        val (socket, store) = ready()
        socket.pages()
        settle()
        listOf("1", "2", "3", "\t").forEach { store.tap(it) }
        assertEquals(listOf("1"), socket.picks())
        assertEquals(listOf(true, true, true), store.shown())

        socket.took()
        settle()
        assertEquals("the screen hasn't shown it yet", listOf("1"), socket.picks())
        socket.pages("1")
        settle()
        assertEquals(listOf("1", "2"), socket.picks())
        assertEquals("d-1", socket.sentOf("answerAgent").last().string("dialog"))
        socket.took()
        socket.pages("1", "2")
        settle()
        socket.took()
        socket.pages("1", "2", "3")
        settle()
        assertEquals(listOf("1", "2", "3", "\t"), socket.picks())
    }

    @Test
    fun `a tick the Mac turns down takes the rest with it`() = runTest {
        val (socket, store) = ready()
        socket.pages()
        settle()
        listOf("1", "2").forEach { store.tap(it) }
        socket.took(error = "The question changed.")
        settle()
        assertNull(store.state.value.ticks["t-1"])
        assertEquals("The question changed.", store.state.value.errors["t-1"])
        assertEquals(listOf(false, false, false), store.shown())
        assertEquals(listOf("1"), socket.picks())
    }

    private companion object {
        const val KEY = "claude_code_t-1"
    }
}
