package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A to-do sent to a tab that's open waits in that tab's prompt box. */
class TodoInTabTest {
    private fun todo(tab: String = "", status: String = "todo"): Todo = Todo.parse(
        JsonObject(
            mapOf(
                "id" to JsonPrimitive("a"),
                "project" to JsonPrimitive("shop"),
                "text" to JsonPrimitive("Fix the cart"),
                "status" to JsonPrimitive(status),
                "tab" to JsonPrimitive(tab)
            )
        )
    )!!

    private fun tab(id: String, cli: String, ended: Boolean = false): TerminalInfo =
        TerminalInfo.parse(
            Json.parseToJsonElement(
                """{"id":"$id","label":"$id","project":"shop","cli":"$cli","agentEnded":$ended}"""
            ) as JsonObject
        )

    @Test
    fun `it reads as waiting in that tab until it runs`() {
        assertNull(todo().waitingTab)
        assertEquals("shop" to "shop-2", todo(tab = "shop|shop-2").waitingTab)
        assertNull(todo(tab = "shop|shop-2", status = "running").waitingTab)
    }

    @Test
    fun `only open tabs running an agent are offered`() {
        val tabs =
            listOf(tab("shell", ""), tab("claude", "claude"), tab("old", "codex", ended = true))
        assertEquals(listOf("claude"), tabs.agentTabs().map { it.id })
    }
}
