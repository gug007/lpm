package cx.lpm.mobile.core.data.usage

import cx.lpm.mobile.core.data.testing.FakeSocket
import cx.lpm.mobile.core.data.testing.SessionHarness
import cx.lpm.mobile.core.data.usage.EarlierUsage.Answer
import cx.lpm.mobile.core.model.string
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

/** Which longer period the Stats screen offers when its own has no usage. */
@OptIn(ExperimentalCoroutinesApi::class)
class EarlierUsageTest {
    private fun stats(days: Int, total: Int, machine: String = ALL_MACHINES) =
        """{"t":"stats","ok":true,"machine":"$machine",""" +
            """"stats":{"days":$days,"totals":{"totalTokens":$total}}}"""

    private val FakeSocket.asked get() = sentOf("stats").map { it["days"].toString().toInt() }

    private class Screen(val socket: FakeSocket, val store: StatsStore) {
        val answer get() = store.state.value.earlier.answer
    }

    private fun TestScope.opened(days: Int): Screen {
        val h = SessionHarness(this)
        val socket = h.connectReady()
        return Screen(socket, h.session.store<StatsStore>().also { it.load(days) })
    }

    private fun TestScope.reply(screen: Screen, frame: String) {
        screen.socket.receive(frame)
        testScheduler.runCurrent()
    }

    @Test
    fun `the shortest longer period with usage is found`() = runTest {
        val s = opened(1)
        reply(s, stats(1, 0))
        reply(s, stats(7, 0))
        assertEquals(Answer.Unknown, s.answer)
        reply(s, stats(30, 5))
        assertEquals(listOf(1, 7, 30), s.socket.asked)
        assertEquals(Answer.Period(30), s.answer)
        assertEquals(1, s.store.state.value.stats?.days)
    }

    @Test
    fun `an empty history has none`() = runTest {
        val s = opened(30)
        reply(s, stats(30, 0))
        reply(s, stats(0, 0))
        assertEquals(listOf(30, 0), s.socket.asked)
        assertEquals(Answer.Never, s.answer)
    }

    @Test
    fun `a period with usage asks for nothing more`() = runTest {
        val s = opened(1)
        reply(s, stats(1, 5))
        assertEquals(listOf(1), s.socket.asked)
        assertEquals(Answer.Unknown, s.answer)
    }

    @Test
    fun `only the reply asked for counts, and a failure leaves it unknown`() = runTest {
        val s = opened(1)
        reply(s, stats(1, 0))
        reply(s, stats(30, 5))
        reply(s, stats(7, 5, machine = "aaaaaaaa"))
        assertEquals(Answer.Unknown, s.answer)
        reply(s, """{"t":"stats","ok":false,"error":"No history"}""")
        reply(s, stats(7, 5))
        assertEquals(Answer.Unknown, s.answer)
    }

    @Test
    fun `a refresh asks again and keeps the answer until then`() = runTest {
        val s = opened(1)
        reply(s, stats(1, 0))
        reply(s, stats(7, 5))
        s.store.load(1)
        reply(s, stats(1, 0))
        assertEquals(listOf(1, 7, 1, 7), s.socket.asked)
        assertEquals(Answer.Period(7), s.answer)
    }

    @Test
    fun `another computer starts over, a closed screen stops asking`() = runTest {
        val s = opened(1)
        reply(s, stats(1, 0))
        reply(s, stats(7, 5))
        s.store.load(1, machine = "aaaaaaaa")
        assertEquals(Answer.Unknown, s.answer)
        reply(s, stats(1, 0, machine = "aaaaaaaa"))
        assertEquals("aaaaaaaa", s.socket.sentOf("stats").last().string("machine"))

        s.store.screenDidClose()
        reply(s, stats(7, 0, machine = "aaaaaaaa"))
        assertEquals(listOf(1, 7, 1, 7), s.socket.asked)
    }
}
