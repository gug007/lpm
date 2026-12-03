package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ConversationRewindTest {
    private fun edit(id: String, path: String) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                "edit", "Edited", "a", true, path, null, null, "", ConversationTool.State.Done
            )
        )
    )

    @Test
    fun `a rewind counts the files changed since and the later prompts that read the same`() {
        val items = listOf(
            ConversationItem("p1", Kind.Prompt("Fix it\nplease", 0)),
            edit("e1", "/a.ts"),
            ConversationItem("p2", Kind.Prompt("Fix it", 0)),
            edit("e2", "/a.ts"),
            edit("e3", "/b.ts")
        )
        assertEquals(
            ConversationRewind.Plan("p1", "Fix it\nplease", 1, 2),
            ConversationRewind.plan(items, "p1")
        )
        assertEquals(
            ConversationRewind.Plan("p2", "Fix it", 0, 2),
            ConversationRewind.plan(items, "p2")
        )
        assertNull(ConversationRewind.plan(items, "e1"))
    }
}
