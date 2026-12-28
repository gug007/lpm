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
            ConversationRewind.Plan("p1", "Fix it\nplease", 1, 2, paths = listOf("/a.ts", "/b.ts")),
            ConversationRewind.plan(items, "p1")
        )
        assertEquals(
            ConversationRewind.Plan("p2", "Fix it", 0, 2, paths = listOf("/a.ts", "/b.ts")),
            ConversationRewind.plan(items, "p2")
        )
        assertNull(ConversationRewind.plan(items, "e1"))
    }

    @Test
    fun `a rewind knows the pictures its prompt holds, and what lpm puts back`() {
        val items = listOf(
            ConversationItem("p1", Kind.Prompt("What's wrong here?", 2)),
            edit("e1", "/a.ts")
        )
        val plan = ConversationRewind.plan(items, "p1")!!
        assertEquals(2, plan.images)
        assertEquals(1, plan.count)
        val files = ConversationRewind.Files(3, whole = false, others = true)
        assertEquals(3, plan.copy(files = files).count)
    }

    @Test
    fun `a rewind says when commands ran since, which it doesn't undo`() {
        val ran = ConversationItem(
            "r1",
            Kind.Tool(
                ConversationTool(
                    "run", "Ran", "touch tmp.txt", true, "", null, null, "",
                    ConversationTool.State.Done
                )
            )
        )
        val items = listOf(ConversationItem("p1", Kind.Prompt("Clean up", 0)), ran)
        assertEquals(
            ConversationRewind.Plan("p1", "Clean up", 0, 0, ran = true),
            ConversationRewind.plan(items, "p1")
        )
    }
}
