package cx.lpm.mobile.core.model

import cx.lpm.mobile.core.model.ConversationItem.Kind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ChatCommandTest {
    private fun prompt(id: String, text: String) = ConversationItem(id, Kind.Prompt(text, 0))

    private fun edit(id: String, path: String) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                "edit", "Edited", "a", true, path, null, null, "", ConversationTool.State.Done
            )
        )
    )

    @Test
    fun `only rewind and status alone are answered in the chat`() {
        assertEquals(ChatCommand.Rewind, ChatCommand.of(" /rewind\n"))
        assertEquals(ChatCommand.Status, ChatCommand.of("/status"))
        assertNull(ChatCommand.of("/rewind now"))
        assertNull(ChatCommand.of("/statusline"))
    }

    @Test
    fun `the rewind list is newest first with the files changed since and no commands`() {
        val items = listOf(
            prompt("p1", "Add a cart"),
            edit("e1", "/cart.ts"),
            prompt("p2", "/compact"),
            prompt("p3", "! npm test"),
            edit("e2", "/cart.ts"),
            edit("e3", "/total.ts"),
            prompt("p4", "Ship it")
        )
        assertEquals(
            listOf("p4" to 0, "p3" to 2, "p1" to 2),
            ConversationRewind.choices(items).map { it.item.id to it.changed }
        )
        assertFalse(ConversationRewind.rewindsTo("/plugin:skill args"))
        assertTrue(ConversationRewind.rewindsTo("/src/cart.ts is broken"))
    }

    @Test
    fun `the status copies as text`() {
        val groups = listOf(
            AgentStatusGroup(rows = listOf(AgentStatusRow("Version", "2.1.337"))),
            AgentStatusGroup("System diagnostics", listOf(AgentStatusRow("", "⚠ Check it")))
        )
        assertEquals(
            "Version: 2.1.337\n\nSystem diagnostics\n⚠ Check it",
            AgentStatusGroup.text(groups)
        )
    }
}
