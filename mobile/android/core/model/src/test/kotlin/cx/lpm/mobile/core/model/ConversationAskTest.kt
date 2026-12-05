package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's src/conversation/ask.test.ts, on the phone's ask. */
class ConversationAskTest {
    private fun tool(
        id: String,
        state: ConversationTool.State = ConversationTool.State.Running,
        what: String = "edit",
        verb: String = "Editing",
        subject: String = "deploy.yml"
    ) = ConversationItem(
        id,
        ConversationItem.Kind.Tool(
            ConversationTool(what, verb, subject, false, "", null, null, "", state)
        )
    )

    private fun prompt(id: String) = ConversationItem(id, ConversationItem.Kind.Prompt(id, 0))

    @Test
    fun `the waiting step is the live turn's newest running call`() {
        val done = ConversationTool.State.Done
        val items = listOf(prompt("p"), tool("a"), tool("b", done), tool("c"), tool("d", done))
        assertEquals("c", ConversationAsk.waitingStep(items)?.id)
        assertNull(ConversationAsk.waitingStep(listOf(tool("a"), prompt("p"), tool("b", done))))
    }

    @Test
    fun `the card's step is none for the agent's own question, which the card already shows`() {
        val done = ConversationTool.State.Done
        val asking = tool("q", what = "other", verb = "Asking")
        assertEquals("a", ConversationAsk.askedStep(listOf(prompt("p"), tool("a")))?.id)
        assertNull(ConversationAsk.askedStep(listOf(prompt("p"), tool("a", done), asking)))
    }

    @Test
    fun `the title names what the step wants and its target`() {
        assertEquals(
            "Claude wants to edit deploy.yml",
            ConversationAsk.title("Claude", tool("a").tool)
        )
        assertEquals(
            "Codex wants to run a command",
            ConversationAsk.title("Codex", tool("a", what = "run", verb = "Running").tool)
        )
        assertNull(ConversationAsk.title("Claude", tool("a", what = "other", verb = "Asking").tool))
        assertNull(ConversationAsk.title("Claude", null))
    }

    @Test
    fun `counts a diff's added and removed lines`() {
        val parts = listOf(
            ConversationPart("File", ConversationPart.Style.Code, "a.ts"),
            ConversationPart("", ConversationPart.Style.Diff, "@@ -3,1 +3,2 @@\n-a\n+b\n+c")
        )
        assertEquals(2 to 1, ConversationAsk.counts(parts))
        assertNull(ConversationAsk.counts(emptyList()))
    }

    private fun option(label: String, typed: Boolean = false) =
        AgentDialogOption("1", label, "", typed)

    @Test
    fun `the agent's recommendation comes off the label`() {
        val picked = ConversationAsk.optionText(option("Yes, hide it elsewhere (Recommended)"))
        assertEquals("Yes, hide it elsewhere", picked.label)
        assertTrue(picked.recommended)
        assertFalse(ConversationAsk.optionText(option("Show it everywhere")).recommended)
        val bare = ConversationAsk.optionText(option("(Recommended)"))
        assertEquals("(Recommended)", bare.label)
        assertFalse(bare.recommended)
    }

    @Test
    fun `the CLI's free-text option reads as a choice`() {
        assertEquals(
            "Something else",
            ConversationAsk.optionText(option("Type something.", typed = true)).label
        )
        assertEquals(
            "Chat about this",
            ConversationAsk.optionText(option("Chat about this", typed = true)).label
        )
        assertEquals("Type something.", ConversationAsk.optionText(option("Type something.")).label)
    }

    @Test
    fun `a pick-many question carries its boxes and submit`() {
        val dialog = AgentDialog.parse(
            Json.parseToJsonElement(
                """{"id": "0123456789abcdef", "question": "Which colors do you like?",
                "options": [{"key": "1", "label": "Red", "checked": false},
                            {"key": "2", "label": "Green", "checked": true},
                            {"key": "3", "label": "Type something", "typed": true, "checked": false},
                            {"key": "4", "label": "Chat about this", "typed": true}],
                "submit": {"key": "\t", "label": "Submit"}}"""
            ).jsonObject
        )!!
        assertEquals(listOf(false, true, false, null), dialog.options.map { it.checked })
        assertEquals(listOf(true, true, false, false), dialog.options.map { it.toggles })
        assertEquals("Submit", dialog.submit?.label)
        assertEquals(AgentDialogOption.SUBMIT_KEY, dialog.submit?.key)
        val older = AgentDialog.parse(
            Json.parseToJsonElement(
                """{"id": "0123456789abcdef", "options": [{"key": "1"}, {"key": "2"}]}"""
            ).jsonObject
        )!!
        assertNull(older.submit)
        assertFalse(older.options.any { it.toggles })
    }
}
