package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's cutPart.test.ts. */
class ConversationPartTest {
    private fun part(text: String, more: String = "") = ConversationPart.parse(
        Json.parseToJsonElement("""{"label":"Output","text":"$text"$more}""").jsonObject
    )

    @Test
    fun `reads without the mark where it was cut`() {
        assertEquals("b\nc…", part("…\\nb\\nc…", ""","earlier":4""").text)
        assertEquals("tail", part("…tail", ""","earlier":4""").text)
        assertEquals("+a\n+b", part("+a\\n+b\\n…", ""","later":4""").text)
        assertEquals("…whole…", part("…whole…").text)
    }

    @Test
    fun `says how much is missing, and where from`() {
        assertEquals(
            "28,900 earlier characters aren't shown",
            part("…", ""","earlier":28900""").missing
        )
        assertEquals("1 more character isn't shown", part("…", ""","later":1""").missing)
        assertNull(part("a").missing)
        assertFalse(part("a").cut)
        assertTrue(part("a", ""","later":3""").cut)
    }

    @Test
    fun `a diff cut at its end isn't counted`() {
        fun diff(later: Int) = ConversationAsk.counts(
            listOf(
                ConversationPart("Diff", ConversationPart.Style.Diff, "+a\n-b", later = later)
            )
        )
        assertEquals(1 to 1, diff(0))
        assertNull(diff(9))
    }
}
