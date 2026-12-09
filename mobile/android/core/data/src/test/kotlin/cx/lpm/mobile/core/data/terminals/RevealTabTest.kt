package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.push.NotificationOpenTarget
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class RevealTabTest {
    private fun TestScope.tab(h: SessionHarness, socket: FakeSocket): TerminalInfo {
        socket.receive(
            """{"t":"terminals","project":"storefront",""" +
                """"terminals":[{"id":"t1","label":"Claude","project":"storefront"}]}"""
        )
        testScheduler.runCurrent()
        return h.terminals.state.value.terminals.getValue("storefront").single()
    }

    @Test
    fun `show on names the computer and asks it to bring the tab forward`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.REVEAL_TAB_FEATURE))
        assertEquals("Studio Mac", h.terminals.revealTabPlace)
        h.terminals.revealOnMac(tab(h, socket))
        testScheduler.runCurrent()
        val sent = socket.sentOf("revealTerminal").single()
        assertEquals("storefront", sent.string("project"))
        assertEquals("t1", sent.string("id"))
    }

    @Test
    fun `show on waits for a computer that can do it`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        assertNull(h.terminals.revealTabPlace)
        h.terminals.revealOnMac(tab(h, socket))
        testScheduler.runCurrent()
        assertEquals(0, socket.sentOf("revealTerminal").size)
    }

    @Test
    fun `the computer's open on phone opens the tab it names`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.REVEAL_TAB_FEATURE))
        socket.receive("""{"t":"openTab","project":"storefront","id":"t1"}""")
        testScheduler.runCurrent()
        assertEquals(
            NotificationOpenTarget(
                serverId = "srv-1",
                project = "storefront",
                kind = NotificationOpenTarget.Kind.Terminal,
                itemId = "t1"
            ),
            h.opens.pending.value
        )
    }

    @Test
    fun `a show on the computer couldn't do says why`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.REVEAL_TAB_FEATURE))
        socket.receive(
            """{"t":"revealTerminal","ok":false,"project":"storefront",""" +
                """"error":"Open the lpm app on your Mac to see this tab there."}"""
        )
        testScheduler.runCurrent()
        assertEquals(
            "Open the lpm app on your Mac to see this tab there.",
            h.session.alerts.alerts.value.actionError
        )
    }
}
