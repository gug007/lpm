package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ConversationHeldTest {
    private val now = 1_000_000L

    private fun json(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    @Test
    fun `a retry says when the request goes out again`() {
        val held = ConversationHeld.parse(
            json(
                """{"kind":"retry","reason":"500 Internal server error","secs":9,
                    "attempt":5,"of":10}"""
            ),
            now
        )
        assertEquals(
            ConversationHeld.Retry("500 Internal server error", now + 9_000, attempt = 5, of = 10),
            held
        )
        assertEquals("in 9s", ConversationHeld.countdown(now + 9_000, now))
        assertEquals("in 1m 35s", ConversationHeld.countdown(now + 95_000, now))
        assertEquals("now", ConversationHeld.countdown(now, now + 2_000))
    }

    @Test
    fun `a limit says when the turn goes on`() {
        assertEquals(
            ConversationHeld.Limit("at 4am"),
            ConversationHeld.parse(json("""{"kind":"limit","when":"at 4am"}"""))
        )
        assertNull(ConversationHeld.parse(json("""{"kind":"limit"}""")))
        assertNull(ConversationHeld.parse(json("""{"kind":"other"}""")))
    }

    @Test
    fun `a compaction is said`() {
        assertEquals(
            ConversationHeld.Compact,
            ConversationHeld.parse(json("""{"kind":"compact"}"""))
        )
        assertEquals("Compacting", WorkingActivity.Compacting.verb)
        assertEquals("the conversation to free up context", WorkingActivity.Compacting.subject)
    }

    @Test
    fun `an error says the agent went on by itself`() {
        fun item(extra: String) = ConversationItem.parse(
            json(
                """{"id":"n","kind":"notice","notice":"error","text":"You've hit your limit"$extra}"""
            )
        )!!
        assertTrue(item(""","resumed":true""").resumed)
        assertFalse(item("").resumed)
    }
}
