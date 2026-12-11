package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.model.ScheduledUpdate
import cx.lpm.mobile.core.model.UpdateVerdict
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.line
import cx.lpm.mobile.core.model.verdict
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.mac.checkAnswer
import cx.lpm.mobile.feature.mac.macSession
import cx.lpm.mobile.feature.mac.progress
import cx.lpm.mobile.feature.mac.readyOn
import cx.lpm.mobile.feature.mac.reconnectOn
import cx.lpm.mobile.feature.mac.settle
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The live Mac's update as the bar reads it: the verdict kept from each check, an
 * install waiting for work to finish, what the restart did once it landed, and asking
 * again when the work running there changes.
 */
class MacUpdateVerdictStoreTest {
    private val TestSession.update: MacUpdateStore get() = store()

    private data class Offered(val t: TestSession, val socket: FakeSocket)

    private fun TestScope.offered(): Offered {
        val t = macSession()
        val socket = t.readyOn()
        socket.checkAnswer(
            extra = """"keepsAgents":true,"scheduled":null,""" +
                """"restart":{"keeps":0,"stops":[],"waits":[{"project":"web","name":"web",""" +
                """"action":"test"}],"hosting":true},""" +
                """"landed":{"from":"0.6.9","to":"0.6.10","restart":{"kept":2,"stopped":0,""" +
                """"ended":1,"actions":0}}"""
        )
        t.settle()
        return Offered(t, socket)
    }

    private fun FakeSocket.agents(vararg values: String) = receive(
        """{"t":"projects","projects":[{"name":"web","statusEntries":[""" +
            values.mapIndexed { i, v -> """{"key":"claude_code_$i","value":"$v"}""" }
                .joinToString(",") +
            "]}]}"
    )

    @Test
    fun `an offer keeps the verdict`() = runTest {
        val t = offered().t
        val state = t.update.state.value
        assertTrue(state.offering)
        assertEquals(UpdateVerdict.Waits, state.impact?.verdict)
        assertEquals("Waits for test · then installs", state.impact?.line)
        assertEquals("2 agents kept running · 1 terminal ended", state.restartSummary("0.6.10"))
        assertEquals("", state.restartSummary("0.6.12"))
    }

    @Test
    fun `an install waiting for work shows until called off`() = runTest {
        val (t, socket) = offered()
        socket.receive(
            """{"t":"updateScheduled","scheduled":{"version":"0.6.12","stable":true,""" +
                """"waiting":"1 action in web"}}"""
        )
        t.settle()
        assertFalse(t.update.state.value.offering)
        assertTrue(t.update.state.value.showsBar)
        t.update.dismiss()
        assertTrue(t.update.state.value.showsBar)

        t.update.unschedule()
        assertEquals(1, socket.sentOf("updateUnschedule").size)
        socket.receive("""{"t":"updateUnschedule","ok":true,"cancelled":true}""")
        t.settle()
        assertNull(t.update.state.value.scheduled)
        assertTrue(t.update.state.value.offering)

        t.update.schedule()
        t.update.schedule()
        assertEquals(1, socket.sentOf("updateSchedule").size)
        assertTrue(t.update.state.value.scheduling)
        socket.receive(
            """{"t":"updateSchedule","ok":true,"scheduled":{"version":"0.6.12","stable":true,""" +
                """"waiting":""}}"""
        )
        t.settle()
        assertFalse(t.update.state.value.scheduling)
        assertEquals(ScheduledUpdate("0.6.12"), t.update.state.value.scheduled)

        socket.receive("""{"t":"updateScheduled","scheduled":null}""")
        t.update.schedule()
        socket.receive("""{"t":"updateSchedule","ok":false,"error":"lpm is already up to date."}""")
        t.settle()
        assertNull(t.update.state.value.scheduled)
        assertEquals("lpm is already up to date.", t.update.state.value.error)
    }

    @Test
    fun `an install running wins over the wait`() = runTest {
        val (t, socket) = offered()
        socket.receive("""{"t":"updateScheduled","scheduled":{"version":"0.6.12"}}""")
        socket.progress("downloading", 40)
        t.settle()
        assertEquals(MacUpdatePhase.Downloading(40), t.update.state.value.phase)
        assertFalse(t.update.state.value.offering)
    }

    @Test
    fun `agents starting or finishing ask the Mac again once they settle`() = runTest {
        val (t, socket) = offered()
        val checks = socket.sentOf("updateCheck").size
        socket.agents("Done")
        t.settle(1_001)
        assertEquals(checks, socket.sentOf("updateCheck").size)

        socket.agents("Running")
        t.settle(500)
        socket.agents("Running", "Waiting")
        t.settle(500)
        assertEquals(checks, socket.sentOf("updateCheck").size)
        t.settle(501)
        assertEquals(checks + 1, socket.sentOf("updateCheck").size)
        assertNull(socket.sentOf("updateCheck").last().bool("force"))

        socket.agents("Running", "Waiting")
        t.settle(1_001)
        assertEquals(checks + 1, socket.sentOf("updateCheck").size)
    }

    @Test
    fun `a Mac that doesn't say what the restart would do isn't asked again`() = runTest {
        val t = macSession()
        val socket = t.readyOn()
        socket.checkAnswer()
        t.settle()
        socket.agents("Running")
        t.session.setInForeground(false)
        t.session.setInForeground(true)
        t.settle(1_001)
        assertEquals(1, socket.sentOf("updateCheck").size)
    }

    @Test
    fun `an install already waiting isn't asked about again`() = runTest {
        val (t, socket) = offered()
        val checks = socket.sentOf("updateCheck").size
        socket.receive("""{"t":"updateScheduled","scheduled":{"version":"0.6.12"}}""")
        socket.agents("Running")
        t.session.setInForeground(false)
        t.session.setInForeground(true)
        t.settle(1_001)
        assertEquals(checks, socket.sentOf("updateCheck").size)
    }

    @Test
    fun `coming back on screen asks the Mac again`() = runTest {
        val (t, socket) = offered()
        val checks = socket.sentOf("updateCheck").size
        t.session.setInForeground(false)
        t.settle(1_001)
        t.session.setInForeground(true)
        t.settle(1_001)
        assertEquals(checks + 1, socket.sentOf("updateCheck").size)
    }

    @Test
    fun `a reconnect drops the pending look and the schedule asked for`() = runTest {
        val (t, socket) = offered()
        t.update.schedule()
        socket.agents("Running")
        t.settle()
        socket.fail()
        t.settle()
        assertFalse(t.update.state.value.scheduling)

        val again = t.reconnectOn("0.6.10")
        assertEquals(1, again.sentOf("updateCheck").size)
        t.settle(1_001)
        assertEquals(1, again.sentOf("updateCheck").size)
    }
}
