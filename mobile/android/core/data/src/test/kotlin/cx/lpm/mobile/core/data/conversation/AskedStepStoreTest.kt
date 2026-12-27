package cx.lpm.mobile.core.data.conversation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's askedStep.test.ts. */
class AskedStepStoreTest {
    private var now = 0L
    private val store = AskedStepStore { now }
    private val state get() = store.state.value

    private fun note(step: String?, at: Long) {
        now = at
        store.note("t", step)
    }

    @Test
    fun `a step is timed from its answer`() {
        note("a", 1)
        assertEquals("a", state.asked["t"])
        note("b", 5)
        assertEquals("b", state.asked["t"])
        assertEquals(mapOf("a" to 5L), state.answeredAt)
        note(null, 9)
        assertNull(state.asked["t"])
        assertEquals(mapOf("a" to 5L, "b" to 9L), state.answeredAt)
    }

    @Test
    fun `asked again, it waits again`() {
        note("a", 1)
        note(null, 2)
        note("a", 3)
        assertNull(state.answeredAt["a"])
        note(null, 8)
        assertEquals(8L, state.answeredAt["a"])
    }

    @Test
    fun `a card that's gone from the screen answered nothing`() {
        note("a", 1)
        store.forget("t")
        note(null, 4)
        assertEquals(AskedSteps(), state)
    }

    @Test
    fun `keeps the newest twenty answers`() {
        for (i in 1..30) note("$i", i.toLong())
        assertEquals((10..29).map(Int::toString), state.answeredAt.keys.toList())
    }
}
