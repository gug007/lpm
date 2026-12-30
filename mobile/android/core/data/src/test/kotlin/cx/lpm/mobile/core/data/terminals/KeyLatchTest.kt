package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class KeyLatchTest {
    private fun TestScope.tabs(socket: FakeSocket) {
        val list = listOf(
            """{"id":"claude","project":"web","label":"a","cli":"claude"}""",
            """{"id":"ended","project":"web","label":"b","cli":"claude","agentEnded":true}""",
            """{"id":"opencode","project":"web","label":"c","cli":"opencode"}""",
            """{"id":"shell","project":"web","label":"d","cli":""}"""
        )
        socket.receive("""{"t":"terminals","project":"web","terminals":$list}""")
        testScheduler.runCurrent()
    }

    @Test
    fun `ctrl then Return sends now in a Claude that runs, and is a plain Return elsewhere`() =
        runTest {
            val h = SessionHarness(this)
            val socket = h.connectReady()
            tabs(socket)
            val store = h.terminals
            listOf("claude", "ended", "opencode", "shell").forEach { id ->
                store.toggleCtrl(id)
                store.typeKey(id, "\r")
                store.toggleCtrl(id)
                store.typeText(id, "\r")
            }
            assertNull(store.state.value.ctrlHeld)
            val typed = socket.sentOf("in").groupBy({ it.string("id") }, { it.string("d") })
            assertEquals(listOf("\u001b[13;5u", "\u001b[13;5u"), typed["claude"])
            listOf("ended", "opencode", "shell").forEach {
                assertEquals(it, listOf("\r", "\r"), typed[it])
            }
        }

    @Test
    fun `without ctrl a Return stays a Return`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        tabs(socket)
        h.terminals.typeKey("claude", "\r")
        assertEquals(listOf("\r"), socket.sentOf("in").map { it.string("d") })
    }
}
