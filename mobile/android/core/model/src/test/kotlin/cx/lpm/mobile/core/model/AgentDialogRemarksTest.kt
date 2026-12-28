package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** What Claude says about the call above its question (PROTOCOL.md, `remarks`). */
class AgentDialogRemarksTest {
    private fun parse(json: String) = AgentDialog.parse(Json.parseToJsonElement(json).jsonObject)!!

    @Test
    fun `reads what Claude says about the call`() {
        val dialog = parse(
            """{"id": "0123456789abcdef", "question": "Do you want to proceed?",
            "details": ["Bash command", "cd src && touch price.tmp"],
            "remarks": ["Compound command contains cd with write operation"],
            "options": [{"key": "1", "label": "Yes", "typed": false, "selected": true},
                        {"key": "2", "label": "No", "typed": false}]}"""
        )
        assertEquals(listOf("Compound command contains cd with write operation"), dialog.remarks)
    }

    @Test
    fun `an older Mac sends none`() {
        val dialog = parse(
            """{"id": "0123456789abcdef", "question": "Do you want to proceed?", "details": [],
            "options": [{"key": "1", "label": "Yes", "typed": false, "selected": true},
                        {"key": "2", "label": "No", "typed": false}]}"""
        )
        assertEquals(emptyList<String>(), dialog.remarks)
        assertEquals(0, dialog.folded)
    }

    @Test
    fun `reads how much of its start is cut off`() {
        val dialog = parse(
            """{"id": "0123456789abcdef", "question": "33. The receipt page", "details": [], "folded": 6,
            "options": [{"key": "1", "label": "Payment", "typed": false, "selected": true},
                        {"key": "2", "label": "Cart", "typed": false}]}"""
        )
        assertEquals(6, dialog.folded)
    }

    @Test
    fun `a question with one answer in view says how many it can't show`() {
        val one = """"id": "0123456789abcdef", "question": "Which one?",
            "options": [{"key": "4", "label": "Later", "typed": false}]"""
        assertNull(AgentDialog.parse(Json.parseToJsonElement("{$one}").jsonObject))
        val dialog = parse("""{$one, "unlisted": 3}""")
        assertEquals(3, dialog.unlisted)
        assertEquals(listOf("4"), dialog.options.map { it.key })
    }
}
