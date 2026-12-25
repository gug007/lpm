package cx.lpm.mobile.core.data.machines

import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A machine of the live Mac's while that Mac isn't connected to it. */
@OptIn(ExperimentalCoroutinesApi::class)
class AwaySectionsTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private val SessionHarness.importer: MachineImporter get() = session.store()

    private fun frame(state: String, rest: String = "") =
        """{"t":"machines","machines":[{"slug":"mini","name":"Mac mini","serverId":"",""" +
            """"state":"$state"$rest}]}"""

    private val seen = ""","projects":[{"name":"home-lab","running":true}]"""
    private val asleep = ""","trouble":{"text":"Not responding","tone":"error","step":"wake"}"""

    @Test
    fun `it keeps its section with why, and the projects last seen on it`() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady()
        live.receive(frame("update", seen))
        settle(1_000)
        val left = h.clock.millis()
        live.receive(frame("offline", asleep))
        settle()

        val section = h.importer.section("mini")!!
        assertTrue(section.isAway)
        assertFalse(section.canOpen)
        assertEquals("Not responding", section.trouble?.text)
        assertEquals(left, section.lastSeen)
        val row = section.rows.single().project
        assertEquals("home-lab", row.name)
        assertFalse(row.running)
    }

    @Test
    fun `an older Mac's offline machine isn't listed, as before`() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady()
        live.receive(frame("update", seen))
        settle()
        live.receive(frame("offline"))
        settle()
        assertNull(h.importer.section("mini"))
    }

    @Test
    fun `its step is taken by the live Mac, and shows until that Mac says how it went`() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady()
        live.receive(frame("offline", asleep))
        settle()
        val section = h.importer.section("mini")!!
        assertEquals(MachineTrouble.Step.Wake, section.step)
        h.importer.take(MachineTrouble.Step.Wake, "mini")
        settle()
        val sent = live.sentOf("machineStep").single()
        assertEquals("mini" to "wake", sent.string("slug") to sent.string("step"))
        assertEquals(MachineTrouble.Waking, h.importer.section("mini")?.trouble)

        live.receive(frame("offline", ""","trouble":{"text":"Didn't wake","tone":"error"}"""))
        settle()
        assertEquals("Didn't wake", h.importer.section("mini")?.trouble?.text)
    }

    @Test
    fun `what only the Mac can fix has no button here`() = runTest {
        val h = SessionHarness(this)
        val live = h.connectReady()
        for (step in listOf("pairAgain", "settings")) {
            live.receive(
                frame("offline", ""","trouble":{"text":"Odd","tone":"error","step":"$step"}""")
            )
            settle()
            assertNull(h.importer.section("mini")?.step)
        }
    }

    @Test
    fun `the demo's Mac mini is listed away and Wake is tried`() = runTest {
        val h = SessionHarness(this)
        h.session.enterDemo()
        settle(2_000)
        val mini = h.importer.current().single()
        assertTrue(mini.isAway)
        assertEquals(listOf("photo-sorter", "home-lab"), mini.rows.map { it.project.name })
        assertNotNull(mini.lastSeen)

        h.importer.take(MachineTrouble.Step.Wake, mini.id)
        assertEquals(MachineTrouble.Waking, h.importer.current().single().trouble)
        settle(7_000)
        assertEquals(MachineTrouble.DidntWake, h.importer.current().single().trouble)

        h.session.exitDemo()
        settle()
        assertTrue(h.importer.away.state.value.seen.isEmpty())
    }
}
