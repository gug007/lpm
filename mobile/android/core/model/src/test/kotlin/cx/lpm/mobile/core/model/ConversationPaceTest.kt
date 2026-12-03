package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** iOS `ConversationShownTests`' pacing cases: the rows take the status with its entries. */
class ConversationPaceTest {
    private val zone = ZoneId.of("America/New_York")
    private val today = LocalDate.of(2026, 12, 2)

    private class Drawn(val live: Boolean, val working: Boolean, val rows: List<ConversationRow>) {
        val ids get() = rows.map { it.id }
    }

    private fun ConversationPace.draw(
        items: List<ConversationItem>,
        live: Boolean,
        settled: Boolean? = null
    ): Drawn {
        read(items, live, settled)
        return Drawn(this.live, working, ConversationRow.rows(items, working, zone, today))
    }

    private fun prompt(id: String) = ConversationItem(id, Kind.Prompt(id, 0))

    private fun read(id: String, path: String) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                "read", "Read", "", false, path, null, null, "", ConversationTool.State.Done
            )
        )
    )

    private fun answer(id: String) = ConversationItem(id, Kind.Text("Changed `a.ts`."))

    @Test
    fun `the agent starting keeps the turn it finished folded until something comes in`() {
        val pace = ConversationPace()
        val items = listOf(prompt("p"), read("r", "src/a.ts"), read("s", "src/b.ts"), answer("a"))
        val finished = pace.draw(items, live = false)
        assertEquals(listOf("p", "work:p", "a"), finished.ids)
        assertNotEquals(finished.rows, ConversationPace().draw(items, live = true).rows)
        // Working before the prompt is in, and still once that's held: the turn stays folded.
        assertEquals(finished.rows, pace.draw(items, live = true).rows)
        val held = pace.draw(items, live = true, settled = true)
        assertTrue(held.live)
        assertFalse(held.working)
        assertEquals(finished.rows, held.rows)
        val next = pace.draw(items + prompt("p2"), live = true)
        assertTrue(next.working)
        assertEquals(listOf("p", "work:p", "a", "p2"), next.ids)
    }

    @Test
    fun `a turn folds with its last answer rather than before it`() {
        val pace = ConversationPace()
        val going = listOf(prompt("p"), read("r", "src/a.ts"), read("s", "src/b.ts"))
        val working = pace.draw(going, live = true)
        assertTrue(working.working)
        // Done before the answer is in: the turn stays open on what it holds.
        val early = pace.draw(going, live = false)
        assertTrue(early.live)
        assertEquals(working.rows, early.rows)
        val done = pace.draw(going + answer("a"), live = false)
        assertFalse(done.live)
        assertEquals(listOf("p", "work:p", "a"), done.ids)
    }

    @Test
    fun `a status with no entries after it is taken once it holds`() {
        val pace = ConversationPace()
        val items = listOf(prompt("p"), read("r", "src/a.ts"), read("s", "src/b.ts"), answer("a"))
        assertTrue(pace.draw(items, live = true).working)
        assertTrue(pace.draw(items, live = false).working)
        val settled = pace.draw(items, live = false, settled = false)
        assertFalse(settled.live)
        assertEquals(listOf("p", "work:p", "a"), settled.ids)
    }

    @Test
    fun `an agent live on an empty conversation has no turn going on`() {
        val pace = ConversationPace()
        pace.read(emptyList(), status = true, settled = null)
        assertTrue(pace.live)
        assertFalse(pace.working)
    }
}
