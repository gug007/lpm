package cx.lpm.mobile.core.data.session

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.SessionHarness
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class EndpointRecoveryTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun TestScope.goOffline(h: SessionHarness) {
        repeat(3) {
            h.transport.last.fail()
            settle(30_000)
        }
    }

    @Test
    fun `a Mac that stops answering is looked for on the network while the app is up`() = runTest {
        val h = SessionHarness(this)
        h.connectReady()
        goOffline(h)

        assertTrue(h.session.state.value.connection is LpmClient.State.Failed)
        assertTrue(h.browser.browsing)
    }

    @Test
    fun `no network browse starts while the app is away`() = runTest {
        val h = SessionHarness(this)
        h.connectReady()
        h.session.setInForeground(false)
        h.session.suspendRecoveryDiscovery()
        goOffline(h)

        assertTrue(h.session.state.value.connection is LpmClient.State.Failed)
        assertFalse(h.browser.browsing)
    }
}
