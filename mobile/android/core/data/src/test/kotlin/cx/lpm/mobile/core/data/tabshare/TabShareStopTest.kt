package cx.lpm.mobile.core.data.tabshare

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Stop Sharing is done only once the Mac says so, however the link behaves meanwhile. */
@OptIn(ExperimentalCoroutinesApi::class)
class TabShareStopTest {
    private val shared =
        """[{"id":"s1","terminalId":"t1","label":"claude","link":"https://x/#a"}]"""

    private class Shared(val harness: SessionHarness, val socket: FakeSocket) {
        val store = harness.session.store<TabShareStore>()
        val share get() = store.state.value.share("t1")
    }

    private fun FakeSocket.stops() =
        sentOf("shareEdit").filter { it["op"] == JsonPrimitive("stop") }.size

    private fun TestScope.shared(): Shared {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.TAB_SHARE_FEATURE))
        socket.receive("""{"t":"tabShares","shares":$shared}""")
        testScheduler.runCurrent()
        return Shared(h, socket)
    }

    private fun TestScope.reconnected(h: SessionHarness): FakeSocket {
        val before = h.transport.sockets.size
        repeat(60) {
            if (h.transport.sockets.size == before) testScheduler.advanceTimeBy(1_000)
        }
        check(h.transport.sockets.size > before) { "never tried again" }
        val socket = h.transport.last
        socket.open()
        testScheduler.runCurrent()
        socket.receive(
            """{"t":"ready","serverId":"srv-1","serverName":"Studio Mac",""" +
                """"features":["${LpmClient.TAB_SHARE_FEATURE}"]}"""
        )
        testScheduler.runCurrent()
        return socket
    }

    @Test
    fun `a stop holds until the Mac no longer lists the share`() = runTest {
        val s = shared()
        s.store.stop(checkNotNull(s.share))
        assertEquals(1, s.socket.stops())
        assertEquals("s1", s.store.state.value.stopping?.id)
        // Someone typing or joining meanwhile sends the list again.
        s.socket.receive("""{"t":"tabShares","shares":$shared}""")
        testScheduler.runCurrent()
        assertNotNull(s.store.state.value.stopping)

        s.socket.receive("""{"t":"shareEdit","ok":true,"shares":[]}""")
        testScheduler.runCurrent()
        assertNull(s.store.state.value.stopping)
        assertNull(s.share)
    }

    @Test
    fun `a stop tapped off the link keeps the share and goes out once, on reconnect`() = runTest {
        val s = shared()
        s.socket.fail()
        testScheduler.runCurrent()
        s.store.stop(checkNotNull(s.share))
        assertNotNull("the tab is still shared", s.share)
        assertNotNull(s.store.state.value.stopping)

        val next = reconnected(s.harness)
        assertEquals(1, next.stops())
        next.receive("""{"t":"tabShares","shares":$shared}""")
        next.receive("""{"t":"shareEdit","ok":true,"shares":[]}""")
        testScheduler.runCurrent()
        assertNull(s.store.state.value.stopping)
        assertTrue(s.store.state.value.shares.isEmpty())
    }

    @Test
    fun `a stop the Mac never answered is asked again`() = runTest {
        val s = shared()
        s.store.stop(checkNotNull(s.share))
        s.socket.fail()
        testScheduler.runCurrent()
        assertNotNull(s.store.state.value.stopping)
        assertEquals(1, reconnected(s.harness).stops())
    }

    @Test
    fun `a refused stop can be tapped again`() = runTest {
        val s = shared()
        s.store.stop(checkNotNull(s.share))
        s.socket.receive("""{"t":"shareEdit","ok":false,"error":"No."}""")
        testScheduler.runCurrent()
        assertNull(s.store.state.value.stopping)
        assertEquals("No.", s.store.state.value.error)
        assertNotNull(s.share)
    }
}
