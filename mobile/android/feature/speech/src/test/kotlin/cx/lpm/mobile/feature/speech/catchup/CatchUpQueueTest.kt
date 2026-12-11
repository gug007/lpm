package cx.lpm.mobile.feature.speech.catchup

import cx.lpm.mobile.core.data.push.AgentAnswerAction
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CatchUpQueueTest {
    @Test
    fun `new replies come after the waiting ones`() {
        val next = CatchUpState.queue(
            listOf(item("a"), item("b"), item("c")),
            index = 0,
            unread = listOf(item("d", at = 9_000), item("c"), item("a"))
        )
        assertEquals(listOf("a", "c", "d"), next.map { it.reply.terminal })
    }

    @Test
    fun `an agent that finished again is read again`() {
        val next = CatchUpState.queue(
            listOf(item("a"), item("b")),
            index = 1,
            unread = listOf(item("a", at = 9_000))
        )
        assertEquals(listOf(5_000L, 5_000L, 9_000L), next.map { it.ts })
    }

    @Test
    fun `a waiting reply takes the text that arrived`() {
        val next = CatchUpState.queue(
            listOf(item("a"), item("b", text = null)),
            index = 0,
            unread = listOf(item("b"))
        )
        assertEquals("All 23 tests pass.", next.last().reply.text)
    }

    @Test
    fun `the answer names the finish`() {
        val answer = item("a").answer("srv-1", "Ship it")
        assertEquals(AgentAnswerAction.Reply, answer.action)
        assertEquals(5_000L, answer.ts)
        assertEquals("claude_code_a", answer.key)
        assertEquals("a", answer.terminalId)
        assertEquals("Ship it", answer.text)
    }

    @Test
    fun `a take ends when the words stop`() {
        val take = CatchUpTake(started = 0)
        assertFalse(take.isOver("", 0f, 7_000))
        assertFalse(take.isOver("Ship", 0.9f, 7_500))
        assertFalse(take.isOver("Ship it", 0.9f, 9_000))
        assertFalse(take.isOver("Ship it", 0.9f, 11_000))
        assertTrue("noise isn't words", take.isOver("Ship it", 0.9f, 11_600))
    }

    @Test
    fun `a take without live words ends when it goes quiet`() {
        val take = CatchUpTake(started = 0)
        assertFalse(take.isOver("", 0.6f, 3_000))
        assertFalse(take.isOver("", 0.1f, 5_000))
        assertTrue(take.isOver("", 0.1f, 5_600))
    }

    @Test
    fun `a take nobody speaks in ends`() {
        assertTrue(CatchUpTake(started = 0).isOver("", 0.1f, 8_100))
    }
}
