package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ConversationPreviewTest {
    private fun tool(id: String, what: String, path: String, state: ConversationTool.State) =
        ConversationItem(
            id,
            Kind.Tool(ConversationTool(what, "Edited", id, true, path, null, null, "", state))
        )

    @Test
    fun `the live turn previews its newest edit`() {
        val done = ConversationTool.State.Done
        val items = listOf(
            tool("old", "edit", "/old.ts", done),
            ConversationItem("p", Kind.Prompt("Fix it", 0)),
            tool("a", "edit", "/a.ts", done),
            tool("b", "edit", "/b.ts", done),
            tool("r", "run", "", done),
            tool("c", "edit", "/c.ts", ConversationTool.State.Failed),
            ConversationItem("t", Kind.Text("Done."))
        )
        assertEquals("b", ConversationPreview.edit(items))
        assertNull(ConversationPreview.edit(items.take(2)))
        assertNull(ConversationPreview.edit(listOf(tool("x", "edit", "", done))))
    }
}
