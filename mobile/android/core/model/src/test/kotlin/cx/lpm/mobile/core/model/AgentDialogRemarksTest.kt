package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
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
    }
}
