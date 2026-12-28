package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** PROTOCOL.md, Answering in words: text boxes and "Chat about this" on a dialog's options. */
class AgentDialogInputTest {
    private fun parse(json: String) = AgentDialog.parse(Json.parseToJsonElement(json).jsonObject)!!

    @Test
    fun `a Mac with agentDialogInput marks its text boxes and Chat about this`() {
        val dialog = parse(
            """{"id": "0123456789abcdef", "question": "Ready to code?",
            "options": [{"key": "1", "label": "Yes", "description": "", "typed": false},
                        {"key": "2", "label": "Tell Claude what to change", "typed": true,
                         "input": true, "text": "use tabs", "approves": true},
                        {"key": "3", "label": "Type something.", "typed": true, "input": true,
                         "text": ""},
                        {"key": "4", "label": "Chat about this", "typed": true, "chat": true}]}"""
        )
        val (yes, plan, own, chat) = dialog.options
        assertEquals(listOf(false, true, true, false), dialog.options.map { it.input })
        assertEquals(listOf(null, "use tabs", "", null), dialog.options.map { it.text })
        assertEquals(listOf(false, true, false, false), dialog.options.map { it.approves })
        assertEquals(listOf(false, false, false, true), dialog.options.map { it.chat })
        assertEquals(AgentDialogOption("1", "Yes", "", typed = false), yes)
        assertTrue(dialog.ends(plan))
        assertTrue(dialog.ends(own))
        assertTrue(dialog.ends(chat))
    }

    @Test
    fun `an older Mac's typed options carry none of it`() {
        val option = parse(
            """{"id": "a", "options": [{"key": "1", "label": "Yes"},
            {"key": "2", "label": "Type something.", "typed": true}]}"""
        ).options[1]
        assertFalse(option.input)
        assertNull(option.text)
        assertFalse(option.approves)
        assertFalse(option.chat)
    }

    @Test
    fun `a text box in a pick-many question is boxed and leaves the question open`() {
        val dialog = parse(
            """{"id": "a", "options": [{"key": "1", "label": "Red", "checked": false},
            {"key": "2", "label": "Type something.", "typed": true, "checked": true,
             "input": true, "text": "Teal"},
            {"key": "3", "label": "Chat about this", "typed": true, "chat": true}],
            "submit": {"key": "\t", "label": "Submit"}}"""
        )
        val (red, own, chat) = dialog.options
        assertEquals(listOf(true, true, false), dialog.options.map { it.boxed })
        assertEquals(
            "only a plain box toggles",
            listOf(true, false, false),
            dialog.options.map {
                it.toggles
            }
        )
        assertFalse(dialog.ends(red))
        assertFalse(dialog.ends(own))
        assertTrue("Chat about this ends it whole", dialog.ends(chat))
    }

    @Test
    fun `an older Mac's typed box still ends the question as before`() {
        val dialog = parse(
            """{"id": "a", "options": [{"key": "1", "label": "Red", "checked": false},
            {"key": "2", "label": "Type something", "typed": true, "checked": false}]}"""
        )
        assertFalse(dialog.options[1].boxed)
        assertTrue(dialog.ends(dialog.options[1]))
    }

    @Test
    fun `in a form a written answer moves on, and Chat about this ends it`() {
        val tabs = listOf("Layout", "Submit").mapIndexed { i, label ->
            AgentDialogTab(label, done = i == 1, current = i == 0)
        }
        val own =
            AgentDialogOption("2", "Type something.", "", typed = true, input = true, text = "")
        val chat = AgentDialogOption("3", "Chat about this", "", typed = true, chat = true)
        val dialog = AgentDialog("f", "Which?", emptyList(), listOf(own, chat), tabs = tabs)
        assertFalse(dialog.ends(own))
        assertTrue(dialog.ends(chat))
    }

    @Test
    fun `an answer's length is counted as the Mac types it`() {
        assertFalse(isAnswerTooLong("a".repeat(1_000)))
        assertTrue(isAnswerTooLong("a".repeat(1_001)))
        assertFalse("each line trimmed", isAnswerTooLong("  " + "a".repeat(1_000) + "  \n\n "))
        assertFalse("an emoji is one", isAnswerTooLong("\uD83D\uDE00".repeat(1_000)))
        assertTrue(isAnswerTooLong("\uD83D\uDE00".repeat(1_001)))
    }

    @Test
    fun `an added choice goes once its box is sent empty`() {
        val own = AgentDialogOption("2", "Other", "", typed = true, checked = true, input = true)
        assertTrue(own.copy(text = "Teal").clears)
        assertFalse(own.copy(text = "").clears)
        assertFalse("not a box among others", own.copy(checked = null, text = "Teal").clears)
        assertTrue(own.copy(text = "Teal and\nblue").holds("Teal and blue"))
        assertFalse(own.copy(text = "Teal").holds("Blue"))
    }
}
