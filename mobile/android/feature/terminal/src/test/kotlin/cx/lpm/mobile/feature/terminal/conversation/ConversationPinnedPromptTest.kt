package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationRow
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** iOS `ConversationPinnedPromptTests`. */
class ConversationPinnedPromptTest {
    private fun prompt(id: String) =
        ConversationRow.Entry(ConversationItem(id, Kind.Prompt("Ask $id", 0)))

    private fun reply(id: String) =
        ConversationRow.Entry(ConversationItem(id, Kind.Text("Said $id")))

    private val rows = listOf(prompt("p1"), reply("r1"), reply("r2"), prompt("p2"), reply("r3"))

    private fun line(top: String?, always: Boolean = false, passed: Boolean = false) =
        ConversationPromptLine.of(rows, top, always, passed)

    @Test
    fun `shows nothing while the first prompt is the top row`() {
        assertNull(line(null))
        assertNull(line("p1"))
        assertNull(line("gone"))
        assertNull(ConversationPromptLine.of(listOf(reply("r1")), "r1", always = true))
    }

    @Test
    fun `shows the prompt of the turn at the top, also once it's brought there`() {
        assertEquals("Ask p1", line("r2")?.prompt?.text)
        assertEquals("p2", line("p2")?.prompt?.row)
        assertEquals("p2", line("r3")?.prompt?.row)
    }

    @Test
    fun `is there from the start with pins to hold`() {
        assertEquals("p1", line(null, always = true)?.prompt?.row)
        assertEquals("p1", line("p1", always = true)?.prompt?.row)
        assertNull(line("p1", always = true)?.before)
    }

    @Test
    fun `steps past a first prompt with only its day over it`() {
        assertEquals("p2", line(null, always = true)?.after)
        val dated = listOf(ConversationRow.Day(LocalDate.of(2026, 1, 2), "p1")) + rows
        assertEquals(
            "p2",
            ConversationPromptLine.of(dated, dated[0].id, always = true)?.after
        )
        val later = listOf(reply("r0")) + rows
        assertEquals("p1", ConversationPromptLine.of(later, "r0", always = true)?.after)
    }

    @Test
    fun `steps back to the turn's own prompt first, then to the one before`() {
        assertEquals("p2", line("r3")?.before)
        assertEquals("p1", line("p2")?.before)
        assertEquals("p2", line("p2", passed = true)?.before)
    }

    @Test
    fun `steps on to the next prompt until the last one`() {
        assertEquals("p2", line("r1")?.after)
        assertNull(line("r3")?.after)
        assertEquals(true, line("r3")?.several)
        val only = ConversationPromptLine.of(listOf(prompt("p1"), reply("r1")), "r1")
        assertEquals(false, only?.several)
    }

    @Test
    fun `reads the newest row once only what comes under it is left at the top`() {
        assertEquals("r3", PinnedPrompt.readRow(rows, "plan"))
        assertEquals("r3", PinnedPrompt.readRow(rows, "end"))
        assertEquals("r2", PinnedPrompt.readRow(rows, "r2"))
        assertEquals("earlier", PinnedPrompt.readRow(rows, "earlier"))
        assertNull(PinnedPrompt.readRow(rows, null))
    }

    @Test
    fun `says a prompt's own words on one line`() {
        assertEquals(
            "Fix it and add a test",
            PinnedPrompt.said("> The handler throws\n\nFix it and\nadd a test")
        )
        assertEquals("> Only a quote", PinnedPrompt.said("> Only a quote"))
    }

    @Test
    fun `leaves out the marks of a prompt's pictures`() {
        assertEquals("Match this", PinnedPrompt.said("[Image #1] Match\n[Image #2] this"))
        assertEquals("Image", PinnedPrompt.said("[Image #1]"))
    }

    @Test
    fun `lists every prompt, and those that hold every word asked for`() {
        fun words(id: String, text: String) =
            ConversationRow.Entry(ConversationItem(id, Kind.Prompt(text, 0), at = 5))
        val rows = listOf(
            words("a", "Test the Queue"),
            reply("r1"),
            words("b", "Rename the queue"),
            words("c", "Add a test")
        )
        val all = ConversationPromptLine.all(rows)
        assertEquals(listOf("a", "b", "c"), all.map { it.row })
        assertEquals(5L, all[0].at)
        fun having(query: String) = ConversationPromptLine.having(query, all).map { it.row }
        assertEquals(listOf("a"), having("queue  test"))
        assertEquals(listOf("a", "b"), having("QUEUE"))
        assertEquals(listOf("a", "b", "c"), having(" "))
        assertEquals(emptyList<String>(), having("billing"))
    }
}
