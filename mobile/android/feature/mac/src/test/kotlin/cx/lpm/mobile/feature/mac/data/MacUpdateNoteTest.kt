package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.data.prefs.PreferenceKeys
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
 * "Updated to lpm X" under the projects list: it goes away by itself only after an update
 * this phone watched that stopped nothing, and never comes back once it's closed.
 */
class MacUpdateNoteTest {
    private val TestSession.update: MacUpdateStore get() = store()
    private val quiet = """"restart":{"kept":2,"stopped":0,"ended":0,"actions":0}"""
    private val stopping = """"restart":{"kept":1,"stopped":1,"ended":0,"actions":0}"""

    private fun FakeSocket.on(
        version: String,
        from: String? = null,
        restart: String? = null,
        newer: String? = null
    ) = checkAnswer(
        latest = newer ?: version,
        available = newer != null,
        current = version,
        extra = from?.let {
            """"landed":{"from":"$it","to":"$version"${restart?.let { r -> ",$r" }.orEmpty()}}"""
        }.orEmpty()
    )

    /** A phone that last saw this Mac on [seen]. */
    private fun TestScope.returning(seen: String?): TestSession = macSession().also { t ->
        seen?.let { t.prefs.setString(PreferenceKeys.macUpdateSeen("srv-1"), it) }
    }

    /** An install followed on this phone from 0.6.10 until the Mac is back on 0.6.12. */
    private fun TestSession.followed(): FakeSocket {
        val socket = readyOn()
        socket.on("0.6.10", newer = "0.6.12")
        settle()
        update.install()
        socket.progress("installing")
        settle()
        socket.fail()
        settle()
        return reconnectOn("0.6.12")
    }

    @Test
    fun `an update watched here that stopped nothing goes away by itself`() = runTest {
        val t = macSession()
        val socket = t.followed()
        assertEquals("0.6.12", t.update.state.value.updatedTo)
        socket.on("0.6.12", from = "0.6.10", restart = quiet)
        t.settle()
        assertNull(t.update.state.value.note)
        assertEquals("2 agents kept running", t.update.state.value.restartSummary("0.6.12"))
        t.settle(8_001)
        assertFalse(t.update.state.value.showsBar)

        socket.fail()
        t.reconnectOn("0.6.12").on("0.6.12", from = "0.6.10", restart = quiet)
        t.settle()
        assertFalse(t.update.state.value.showsBar)
    }

    @Test
    fun `one that stopped work stays until closed, and then for good`() = runTest {
        val t = macSession()
        val socket = t.followed()
        socket.on("0.6.12", from = "0.6.10", restart = stopping)
        t.settle(8_001)
        val state = t.update.state.value
        assertNull(state.phase)
        assertEquals("0.6.12", state.updatedTo)
        assertEquals(
            "1 agent kept running · 1 agent stopped mid-task",
            state.restartSummary("0.6.12")
        )

        // Another launch, before the Mac has answered its check.
        socket.fail()
        t.update.reset()
        val again = t.reconnectOn("0.6.12")
        assertEquals("0.6.12", t.update.state.value.updatedTo)
        assertEquals(
            "1 agent kept running · 1 agent stopped mid-task",
            t.update.state.value.restartSummary("0.6.12")
        )

        t.update.dismiss()
        assertFalse(t.update.state.value.showsBar)
        again.on("0.6.12", from = "0.6.10", restart = stopping)
        t.settle()
        assertFalse(t.update.state.value.showsBar)
        again.fail()
        t.reconnectOn("0.6.12").on("0.6.12", from = "0.6.10", restart = stopping)
        t.settle()
        assertFalse(t.update.state.value.showsBar)
    }

    @Test
    fun `one nobody watched stays even if it stopped nothing`() = runTest {
        val t = returning("0.6.10")
        t.readyOn("0.6.12").on("0.6.12", from = "0.6.10")
        t.settle(8_001)
        assertEquals("0.6.12", t.update.state.value.updatedTo)
        assertTrue(t.update.state.value.showsBar)
    }

    @Test
    fun `a phone new to the Mac isn't told of an update before it`() = runTest {
        val t = returning(null)
        t.readyOn("0.6.12").on("0.6.12", from = "0.6.10", restart = stopping)
        t.settle()
        assertNull(t.update.state.value.updatedTo)
    }

    @Test
    fun `a Mac that doesn't say looks as before`() = runTest {
        val t = returning("0.6.10")
        t.readyOn("0.6.12").on("0.6.12")
        t.settle()
        assertFalse(t.update.state.value.showsBar)
    }

    @Test
    fun `two unread updates are told as one, from the first release`() = runTest {
        val t = returning("0.6.10")
        val socket = t.readyOn("0.6.11")
        socket.on("0.6.11", from = "0.6.10", restart = stopping)
        t.settle()
        socket.fail()
        t.reconnectOn("0.6.12").on(
            "0.6.12",
            from = "0.6.11",
            restart = """"restart":{"kept":2,"stopped":1,"ended":0,"actions":1}"""
        )
        t.settle()
        val state = t.update.state.value
        assertEquals("0.6.10", state.note?.from)
        assertEquals(
            "2 agents kept running · 2 agents stopped mid-task · 1 action stopped",
            state.restartSummary("0.6.12")
        )
    }

    @Test
    fun `closing the note leaves a newer release on offer`() = runTest {
        val t = returning("0.6.10")
        t.readyOn("0.6.12").on("0.6.12", from = "0.6.10", newer = "0.6.13")
        t.settle()
        assertEquals("0.6.12", t.update.state.value.updatedTo)
        t.update.dismiss()
        val state = t.update.state.value
        assertNull(state.dismissed)
        assertTrue(state.offering)
        assertTrue(state.showsBar)
    }
}
