package cx.lpm.mobile.core.watch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The agents at work, growing old on the watch with no word from the phone. */
class WatchWorkingTest {
    private val minute = 60_000L
    private val working = WatchWorking(
        listOf(
            WatchWorker("a", "API", "Claude", since = 0, asOf = 12 * minute),
            WatchWorker("b", "Web", "Codex", since = null, asOf = 20 * minute)
        ),
        WatchWorking.More(3, asOf = 30 * minute)
    )

    @Test
    fun itCountsTheUnnamedAndIsAsOldAsItsOldest() {
        assertEquals(5, working.count)
        assertEquals(12 * minute, working.asOf)
    }

    @Test
    fun eachAgentGoesTwoHoursAfterItWasLastKnownAtWork() {
        assertEquals(working, working.at(60 * minute))
        assertEquals(listOf("b"), working.at(133 * minute)!!.agents.map { it.id })
        assertEquals(3, working.at(145 * minute)!!.count)
        assertNull(working.at(150 * minute))
    }

    @Test
    fun itsTimeCountsUpOnlyWhileItsKnownToWork() {
        val agent = working.agents[0]
        assertEquals("13m", agent.elapsed(13 * minute + 59_000))
        assertEquals("12m", agent.elapsed(40 * minute))
        assertEquals("<1m", agent.copy(since = 12 * minute).elapsed(40 * minute))
        assertNull(working.agents[1].elapsed(40 * minute))
    }

    @Test
    fun aStateKnownWithinTwoMinutesIsCurrent() {
        assertNull(WatchAge.old(0, 2 * minute - 1))
        assertEquals("2m", WatchAge.old(0, 2 * minute))
        assertEquals("3h", WatchAge.old(0, 200 * minute))
    }

    @Test
    fun aReplyFromAPhoneWithoutWorkingStillReads() {
        val old = WatchWire.reply("""{"items":[]}""".encodeToByteArray())!!
        assertEquals(emptyList<Any>(), old.items)
        assertNull(old.working)
        val reply = WatchReply(items = emptyList(), working = working)
        assertEquals(reply, WatchWire.reply(WatchWire.encode(reply)))
    }
}
