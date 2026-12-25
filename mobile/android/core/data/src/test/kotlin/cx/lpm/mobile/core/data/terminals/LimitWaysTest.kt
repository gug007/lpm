package cx.lpm.mobile.core.data.terminals

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class LimitWaysTest {
    private val set = """"continues":{"id":"sl-1","at":1800000030000}"""

    private fun TestScope.stopped(
        h: SessionHarness,
        socket: FakeSocket,
        more: String = ""
    ): TerminalInfo {
        socket.receive(
            """{"t":"terminals","project":"storefront","terminals":[{"id":"t1",""" +
                """"label":"Claude","project":"storefront","limitStop":{"kind":"limit",""" +
                """"account":"default","accountLabel":"Main login","window":"weekly",""" +
                """"resetsAt":1800000000,"continueAt":1800000030000$more}}]}"""
        )
        testScheduler.runCurrent()
        return h.terminals.state.value.terminals.getValue("storefront").single()
    }

    private fun SessionHarness.shown(tab: TerminalInfo) =
        terminals.limitStop(terminals.state.value, tab)

    @Test
    fun `the ways on are asked of the Mac, and Cancel takes the continue off`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.LIMIT_WAYS_FEATURE))
        val tab = stopped(h, socket, ",$set")
        val continues = h.shown(tab)?.continues
        assertEquals("sl-1", continues?.id)

        h.terminals.continueAtReset(tab)
        h.terminals.continueWithModel(tab)
        h.terminals.cancelContinue(continues!!)
        testScheduler.runCurrent()
        for (t in listOf("continueAtReset", "continueWithModel")) {
            val sent = socket.sentOf(t).single()
            assertEquals("storefront", sent.string("project"))
            assertEquals("t1", sent.string("id"))
        }
        assertEquals("sl-1", socket.sentOf("queuedRemove").single().string("id"))
    }

    @Test
    fun `an older Mac's stop has only the ways it knows`() = runTest {
        val h = SessionHarness(this)
        val tab = stopped(h, h.connectReady(), ",$set")
        val shown = h.shown(tab)
        assertNotNull(shown)
        assertNull(shown?.continueAt)
        assertNull(shown?.continues)
    }

    @Test
    fun `a stop put away stays away when its continue is set or taken off`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.LIMIT_WAYS_FEATURE))
        h.terminals.dismissLimitStop(stopped(h, socket))
        assertNull(h.shown(stopped(h, socket, ",$set")))
    }

    @Test
    fun `one the Mac couldn't do says why`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.LIMIT_WAYS_FEATURE))
        socket.receive(
            """{"t":"continueAtReset","ok":false,"project":"storefront","id":"t1",""" +
                """"error":"That limit is over. Send a message to go on."}"""
        )
        testScheduler.runCurrent()
        assertEquals(
            "That limit is over. Send a message to go on.",
            h.session.alerts.alerts.value.actionError
        )
    }
}
