package cx.lpm.mobile.core.data.machines

import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.mac.MacVia
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.core.model.WakeTarget
import cx.lpm.mobile.core.model.bool
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class PairedMachineFeedsTest {
    private fun TestScope.settle(millis: Long = 0) {
        testScheduler.advanceTimeBy(millis)
        testScheduler.runCurrent()
    }

    private fun record(host: String, serverId: String, name: String, via: MacVia? = null) =
        MacRecord(
            localId = MacRecord.newLocalId(),
            serverId = serverId,
            name = name,
            hosts = listOf(host),
            port = 8765,
            via = via
        )

    private class Setup(val h: SessionHarness, val feeds: PairedMachineFeeds, val other: MacRecord)

    /** The live Mac at .20 and another machine paired here at .30. */
    private fun TestScope.twoMacs(
        vararg extra: MacRecord,
        h: SessionHarness = SessionHarness(this)
    ): Setup {
        val live = record("192.168.1.20", "srv-1", "Studio Mac")
        val other = record("192.168.1.30", "srv-2", "Build Box")
        h.macStore.saveRecords(listOf(live, other) + extra)
        h.macStore.saveActiveId(live.localId)
        h.credentials.save("dev-1", "tok-1", live.localId)
        h.credentials.save("dev-2", "tok-2", other.localId)
        h.session.bootstrap()
        settle()
        val socket = h.transport.last
        socket.open()
        settle()
        socket.receive("""{"t":"ready","serverId":"srv-1","serverName":"Studio Mac"}""")
        settle()
        val feeds = PairedMachineFeeds(
            h.session,
            h.prefs,
            h.credentials,
            h.clients,
            h.prober,
            ThisDevice("Test Phone"),
            backgroundScope
        )
        feeds.listAppeared(true)
        settle()
        return Setup(h, feeds, other)
    }

    private fun FakeSocket.ready() {
        open()
        receive("""{"t":"ready","serverId":"srv-2","serverName":"Build Box"}""")
    }

    @Test
    fun `another machine paired here stays unticked until it is picked`() = runTest {
        val s = twoMacs()
        val sockets = s.h.transport.sockets.size
        assertTrue(s.feeds.choices.value.ticked.isEmpty())
        assertEquals(setOf(s.h.session.state.value.activeMacId), s.feeds.shownIds.first())
        assertEquals(sockets, s.h.transport.sockets.size)
        assertTrue(s.feeds.listedSections.first().isEmpty())
    }

    @Test
    fun `Show All Machines left on keeps every machine ticked`() = runTest {
        val h = SessionHarness(this)
        h.prefs.setBool(PreferenceKeys.ALL_MACHINES, true)
        val s = twoMacs(h = h)
        assertTrue(s.other.localId in s.feeds.shownIds.first())
        assertEquals("saved:" + s.other.localId, s.feeds.listedSections.first().single().id)
    }

    @Test
    fun `clearing the live Mac moves to the next ticked machine, and the last stays`() = runTest {
        val s = twoMacs()
        val live = s.h.session.state.value.activeMacId!!
        s.feeds.toggle(live)
        settle()
        assertEquals(live, s.h.session.state.value.activeMacId)

        s.feeds.toggle(s.other.localId)
        settle()
        s.feeds.toggle(live)
        settle()
        assertEquals(s.other.localId, s.h.session.state.value.activeMacId)
        assertEquals(setOf(s.other.localId), s.feeds.shownIds.first())
    }

    @Test
    fun `a saved machine lists its projects read-only, away, and follows their changes`() =
        runTest {
            val s = twoMacs()
            s.h.prober.reachable += "192.168.1.30"
            s.feeds.toggle(s.other.localId)
            settle()
            assertTrue(s.other.localId in s.feeds.choices.value.ticked)
            val connecting = s.feeds.listedSections.first().single()
            assertEquals("saved:" + s.other.localId, connecting.id)
            assertEquals("Build Box", connecting.machine.name)
            assertEquals(MachineFeedNote.Connecting, connecting.note)

            val socket = s.h.transport.last
            assertTrue(socket.url.contains("192.168.1.30"))
            socket.ready()
            settle()
            assertEquals(false, socket.sentOf("presence").last().bool("active"))
            assertEquals(1, socket.sentOf("projects").size)
            assertTrue(socket.sentOf("sub").isEmpty())

            socket.receive("""{"t":"projects","projects":[{"name":"api"},{"name":"worker"}]}""")
            settle()
            val ready = s.feeds.listedSections.first().single()
            assertNull(ready.note)
            assertEquals(listOf("api", "worker"), ready.rows.map { it.project.name })
            assertEquals(ready, s.feeds.section(ready.id))

            socket.receive("""{"t":"projects-changed"}""")
            socket.receive("""{"t":"status-changed","project":"api"}""")
            settle(399)
            assertEquals(1, socket.sentOf("projects").size)
            settle(1)
            assertEquals(2, socket.sentOf("projects").size)

            s.feeds.toggle(s.other.localId)
            settle()
            assertTrue(s.feeds.listedSections.first().isEmpty())
            assertTrue(s.feeds.feeds.value.isEmpty())
        }

    @Test
    fun `a machine that doesn't answer is probed again after a growing wait`() = runTest {
        val s = twoMacs()
        s.feeds.toggle(s.other.localId)
        settle()
        val section = s.feeds.listedSections.first().single()
        assertTrue(section.isAway)
        assertEquals("lpm isn't answering", section.trouble?.text)
        assertEquals(MachineTrouble.Step.Reconnect, section.step)
        val probes = { s.h.prober.probed.count { it == "192.168.1.30" } }
        // 5 s, then 15 s, each give or take 15 %.
        assertEquals(1, probes())
        settle(4_249)
        assertEquals(1, probes())
        settle(1_502)
        assertEquals(2, probes())
        settle(11_248)
        assertEquals(2, probes())
        settle(6_002)
        assertEquals(3, probes())

        s.h.prober.reachable += "192.168.1.30"
        s.h.session.setInForeground(false)
        settle()
        assertTrue(s.feeds.feeds.value.isEmpty())
        s.h.session.setInForeground(true)
        settle()
        assertEquals(4, probes())
    }

    @Test
    fun `its projects stay as last seen until it answers again`() = runTest {
        val s = twoMacs()
        s.h.prober.reachable += "192.168.1.30"
        s.feeds.toggle(s.other.localId)
        settle()
        val socket = s.h.transport.last
        socket.ready()
        socket.receive("""{"t":"projects","projects":[{"name":"api","running":true}]}""")
        settle()
        val live = s.feeds.listedSections.first().single()
        assertTrue(live.canOpen)

        s.h.prober.reachable -= "192.168.1.30"
        socket.receive("""{"t":"error","error":"revoked"}""")
        settle()
        val away = s.feeds.section(live.id)!!
        assertEquals("No longer authorized", away.trouble?.text)
        assertEquals(MachineTrouble.Step.PairAgain, away.step)
        assertEquals(false, away.canOpen)
        assertEquals(listOf("api"), away.rows.map { it.project.name })
        assertEquals(false, away.rows.single().project.running)
        assertEquals(s.h.clock.millis(), away.lastSeen)

        s.feeds.take(away.id)
        assertEquals(s.other.localId, s.h.session.link.state.value.repairMacId)
    }

    @Test
    fun `Reconnect tries at once, and Wake keeps trying for a minute`() = runTest {
        // Documentation addresses: waking sends real packets.
        val attic = record("203.0.113.30", "srv-4", "Attic")
        val s = twoMacs(attic)
        s.h.credentials.save("dev-4", "tok-4", attic.localId)
        s.h.prober.silent += "203.0.113.30"
        s.feeds.toggle(attic.localId)
        settle()
        val probes = { s.h.prober.probed.count { it == "203.0.113.30" } }
        val id = savedSection(attic.localId)
        s.feeds.take(id)
        settle()
        assertEquals(2, probes())
        assertEquals("Not responding", s.feeds.section(id)?.trouble?.text)

        s.h.session.updateMac(attic.localId) {
            it.copy(wake = listOf(WakeTarget("", "192.0.2.1", "192.0.2.255")))
        }
        settle()
        assertEquals(MachineTrouble.Step.Wake, s.feeds.section(id)?.step)
        s.feeds.take(id)
        settle(30_000)
        assertEquals(MachineTrouble.Waking, s.feeds.section(id)?.trouble)
        settle(31_000)
        assertEquals(MachineTrouble.DidntWake, s.feeds.section(id)?.trouble)
    }

    @Test
    fun `a link closes a while after the list goes, and its projects stay listed`() = runTest {
        val s = twoMacs()
        s.h.prober.reachable += "192.168.1.30"
        s.feeds.toggle(s.other.localId)
        settle()
        val socket = s.h.transport.last
        socket.ready()
        settle()
        socket.receive("""{"t":"projects","projects":[{"name":"api"},{"name":"worker"}]}""")
        settle()

        s.feeds.listAppeared(false)
        settle(29_999)
        assertEquals(false, socket.closed)
        settle(1)
        assertEquals(true, socket.closed)
        val away = s.feeds.listedSections.first().single()
        assertEquals(listOf("api", "worker"), away.rows.map { it.project.name })

        val sockets = s.h.transport.sockets.size
        s.feeds.listAppeared(true)
        settle()
        assertEquals(sockets + 1, s.h.transport.sockets.size)
        val back = s.feeds.listedSections.first().single()
        assertNull(back.note)
        assertEquals(listOf("api", "worker"), back.rows.map { it.project.name })
    }

    @Test
    fun `a quick look away keeps the link`() = runTest {
        val s = twoMacs()
        s.h.prober.reachable += "192.168.1.30"
        s.feeds.toggle(s.other.localId)
        settle()
        val socket = s.h.transport.last
        socket.ready()
        settle()
        var answered = 0
        val live = { millis: Long ->
            repeat((millis / 1_000).toInt()) {
                settle(1_000)
                repeat(socket.sentOf("ping").size - answered) {
                    socket.receive("""{"t":"pong"}""")
                    answered += 1
                }
            }
        }
        s.feeds.listAppeared(false)
        live(10_000)
        s.feeds.listAppeared(true)
        live(60_000)
        assertEquals(false, socket.closed)
        assertEquals(1, s.h.transport.sockets.count { it.url.contains("192.168.1.30") })
    }

    @Test
    fun `a machine paired here lists over its own connection, not through the live Mac`() =
        runTest {
            val through = record("10.0.0.5", "srv-3", "Pi", MacVia(macId = "x", slug = "pi"))
            val s = twoMacs(through)
            val box =
                """{"slug":"build-box","name":"Build Box","serverId":"srv-2","state":"ready",""" +
                    """"projects":[{"name":"api"}]}"""
            s.h.transport.sockets.first().receive("""{"t":"machines","machines":[$box]}""")
            settle()
            val listed = s.feeds.listedSections.first().single()
            assertEquals("saved:" + s.other.localId, listed.id)
            // Not reached from here yet: the live Mac's word for its projects stands in.
            assertTrue(listed.isAway)
            assertEquals(listOf("api"), listed.rows.map { it.project.name })
            assertNull(listed.lastSeen)
            assertEquals(setOf(s.other.localId), s.feeds.feeds.value.keys)

            s.feeds.toggle(s.other.localId)
            settle()
            assertTrue(s.feeds.listedSections.first().isEmpty())
            assertEquals(setOf(s.other.localId), s.feeds.choices.value.cleared)
        }
}
