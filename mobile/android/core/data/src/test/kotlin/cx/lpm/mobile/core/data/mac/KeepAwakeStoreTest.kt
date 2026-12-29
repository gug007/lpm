package cx.lpm.mobile.core.data.mac

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.model.MacKeepAwake
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.string
import java.time.Duration
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class KeepAwakeStoreTest {
    private val SessionHarness.keepAwake: KeepAwakeStore get() = session.store()

    private fun TestScope.receive(socket: FakeSocket, frame: String) {
        socket.receive(frame)
        testScheduler.runCurrent()
    }

    private fun FakeSocket.sets() =
        sentOf("keepAwakeSet").map { it.string("mode") to it.int("minutes") }

    @Test
    fun `adding time asks the Mac to extend and clears the last error`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.KEEP_AWAKE_FEATURE))
        receive(
            socket,
            """{"t":"keepAwakeSet","ok":false,"error":"Nope.",""" +
                """"state":{"mode":"timed","active":true,"endsIn":600000}}"""
        )
        assertEquals("Nope.", h.keepAwake.state.value.error)
        assertEquals(MacKeepAwake.Mode.Timed, h.keepAwake.state.value.keepAwake?.mode)

        h.keepAwake.extend(60)
        testScheduler.runCurrent()
        assertEquals(listOf<Pair<String?, Int?>>("extend" to 60), socket.sets())
        assertNull(h.keepAwake.state.value.error)
    }

    @Test
    fun `a limit bar's Keep awake goes back to what it was when it's canceled`() = runTest {
        val h = SessionHarness(this)
        val socket = h.connectReady(listOf(LpmClient.KEEP_AWAKE_FEATURE))
        val now = h.session.env.clock.instant()
        val at = now.plus(Duration.ofHours(3))
        receive(socket, """{"t":"keepAwake","state":{"mode":"agents","active":true}}""")

        val timed = """{"t":"keepAwake","state":{"mode":"timed","active":true,"endsIn":11100000}}"""
        h.keepAwake.hold("a", at, now)
        h.keepAwake.hold("b", at, now)
        receive(socket, timed)
        assertTrue("a" in h.keepAwake.state.value.held)

        // Another tab still waits for that time.
        h.keepAwake.release("a", listOf(at.toEpochMilli()), now)
        h.keepAwake.release("b", emptyList(), now)
        testScheduler.runCurrent()
        assertEquals(
            listOf<Pair<String?, Int?>>("timed" to 185, "timed" to 185, "agents" to null),
            socket.sets()
        )

        // Changed on the Mac since: it stays.
        h.keepAwake.hold("c", at, now)
        receive(socket, """{"t":"keepAwake","state":{"mode":"always","active":true}}""")
        h.keepAwake.release("c", emptyList(), now)
        testScheduler.runCurrent()
        assertEquals(4, socket.sets().size)
        assertTrue(h.keepAwake.state.value.held.isEmpty())
    }
}
