package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * A permission prompt's yes and no answered with words, and the box a message sent while a
 * question waits answers (PROTOCOL.md, Answering in words; the desktop's amendBox, answerBox).
 */
class AgentDialogAmendTest {
    private fun parse(json: String) = AgentDialog.parse(Json.parseToJsonElement(json).jsonObject)!!

    private val prompt = parse(
        """{"id": "0123456789abcdef", "question": "Do you want to proceed?",
        "details": ["npm test"],
        "options": [{"key": "1", "label": "Yes", "typed": false, "selected": true,
                     "amends": true},
                    {"key": "2", "label": "Yes, and don't ask again for npm test",
                     "typed": false},
                    {"key": "3", "label": "No", "typed": false, "amends": true}]}"""
    )

    @Test
    fun `a Mac with agentDialogAmend marks the yes and the no`() {
        assertEquals(listOf(true, false, true), prompt.options.map { it.amends })
        assertTrue(prompt.options.none { it.input })
    }

    @Test
    fun `each opens a box named for what it tells the agent, in option order`() {
        val (yes, no) = prompt.amendBoxes("Codex")
        assertEquals("Yes, and tell Codex what to do next", yes.label)
        assertEquals("No, and tell Codex what to do differently", no.label)
        assertEquals(listOf("1", "3"), listOf(yes.key, no.key))
        listOf(yes, no).forEach {
            assertTrue(it.amends && it.input && it.typed)
            assertEquals("", it.text)
            assertEquals("", it.description)
            assertFalse(it.approves)
            assertTrue("answering it ends the question", prompt.ends(it))
        }
        assertFalse(yes.refuses)
        assertTrue(no.refuses)
    }

    @Test
    fun `a deny is a no`() {
        val deny = AgentDialogOption("2", "Deny", "", typed = false, amends = true)
        assertEquals("No, and tell Claude what to do differently", deny.amendBox("Claude").label)
        assertFalse(AgentDialogOption("1", "Nope, fine", "", typed = false).refuses)
    }

    @Test
    fun `an older Mac's prompt has no boxes to amend with`() {
        val older = parse(
            """{"id": "a", "options": [{"key": "1", "label": "Yes"},
            {"key": "2", "label": "No"}]}"""
        )
        assertTrue(older.amendBoxes("Claude").isEmpty())
    }

    @Test
    fun `a message answers the highlighted box, else the first, else none`() {
        val plan = parse(
            """{"id": "a", "question": "Ready to code?", "options": [
            {"key": "1", "label": "Yes", "typed": false, "selected": true},
            {"key": "2", "label": "Tell Claude what to change", "typed": true, "input": true,
             "text": "", "approves": true},
            {"key": "3", "label": "Type something.", "typed": true, "input": true, "text": ""}]}"""
        )
        assertEquals("2", plan.answerBox()?.key)
        val onOwn = plan.copy(
            options = plan.options.map { it.copy(selected = it.key == "3") }
        )
        assertEquals("3", onOwn.answerBox()?.key)
        assertNull(prompt.answerBox())
    }
}
