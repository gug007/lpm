package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationTodo.State
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ConversationShortPlanTest {
    /** One item a letter: "d" done, "a" active, "p" to do. */
    private fun plan(states: String) = states.mapIndexed { i, state ->
        ConversationTodo(
            "${i + 1}",
            when (state) {
                'd' -> State.Done
                'a' -> State.Active
                else -> State.Pending
            }
        )
    }

    private fun short(states: String) = ConversationShortPlan.of(plan(states))

    @Test
    fun `a short plan, or one that's done, shows whole`() {
        assertNull(short("ddappp"))
        assertNull(short("dddddddd"))
    }

    @Test
    fun `a long one is the item it's on and the two after`() {
        val short = short("dddddappppppp")!!
        assertEquals(5, short.done)
        assertEquals(listOf("6", "7", "8"), short.next.map { it.text })
        assertEquals(5, short.left)
        assertEquals(true, short.after)
    }

    @Test
    fun `one with nothing done says so, and near its end leaves nothing out`() {
        assertEquals(0, short("appppppp")!!.done)
        assertEquals(0, short("dddddapp")!!.left)
        assertEquals(listOf("1", "2", "3"), short("pppppppp")!!.next.map { it.text })
    }

    @Test
    fun `items skipped before the active one aren't after it`() {
        val short = short("dppappppp")!!
        assertEquals(listOf("4", "5", "6"), short.next.map { it.text })
        assertEquals(5, short.left)
        assertEquals(false, short.after)
    }
}
