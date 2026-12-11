package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationRow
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

    @Test
    fun `pins nothing while the top row is the first or a prompt`() {
        assertNull(PinnedPrompt.prompt(rows, null))
        assertNull(PinnedPrompt.prompt(rows, "p1"))
        // Going back to a pinned prompt brings it to the top: the one before doesn't pin.
        assertNull(PinnedPrompt.prompt(rows, "p2"))
    }

    @Test
    fun `pins the prompt of the turn at the top`() {
        assertEquals("Ask p1", PinnedPrompt.prompt(rows, "r2")?.text)
        assertEquals("p2", PinnedPrompt.prompt(rows, "r3")?.row)
        assertNull(PinnedPrompt.prompt(rows, "gone"))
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
}
