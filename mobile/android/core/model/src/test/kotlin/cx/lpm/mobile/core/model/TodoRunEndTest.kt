package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

/** How a to-do's run ended, and how long its agent was at it. */
class TodoRunEndTest {
    private fun item(fields: String = ""): Todo = Todo.parse(
        Json.parseToJsonElement(
            """{"id":"a","project":"shop","text":"Fix the cart","status":"review"$fields}"""
        ) as JsonObject
    )!!

    @Test
    fun `a run says how it ended, and an older Mac's reads as finished`() {
        assertEquals(Todo.End.Finished, item().ended)
        assertEquals(Todo.End.Finished, item(""","ended":"later"""").ended)
        assertEquals(Todo.End.Stopped, item(""","ended":"stopped"""").ended)
        assertEquals(Todo.End.Error, item(""","ended":"error"""").ended)
        val timed = item(""","endedAt":5,"workedMs":60000""")
        assertEquals(5L, timed.endedAt)
        assertEquals(60_000L, timed.workedMs)
    }

    @Test
    fun `how long it ran`() {
        assertEquals("", todoRanFor(0))
        assertEquals("1 min", todoRanFor(20_000))
        assertEquals("14 min", todoRanFor(14 * 60_000))
        assertEquals("1h", todoRanFor(60 * 60_000))
        assertEquals("1h 5m", todoRanFor(65 * 60_000))
    }
}
