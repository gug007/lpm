package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * An MCP server's form, and the rest of what a prompt is about, as the Mac sends them
 * (PROTOCOL.md, An MCP server's form).
 */
class McpFormTest {
    private fun parse(json: String) = AgentDialog.parse(Json.parseToJsonElement(json).jsonObject)

    private val order = parse(
        """{"id": "f-1", "question": "Fill in your order details", "details": [], "options": [],
        "mcpForm": {"server": "asker", "message": "Fill in your order details", "above": 0,
          "below": 1, "fields": [
            {"label": "Name", "required": true, "value": "Ada", "current": false,
             "description": "Who the order is for"},
            {"label": "Extras", "required": false, "value": "Card", "current": true,
             "kind": "list", "many": true, "choices": [
               {"label": "Card", "picked": true, "current": false},
               {"label": "Bow", "picked": false, "current": true}]}]}}"""
    )!!

    @Test
    fun `a form is a dialog with no options to pick from`() {
        val form = order.mcpForm!!
        assertEquals("asker", form.server)
        assertEquals(listOf("Name", "Extras"), form.fields.map { it.label })
        assertEquals("Who the order is for", form.fields[0].description)
        assertNull(form.fields[0].kind)
        val extras = form.current!!
        assertEquals(McpFormField.Kind.List, extras.kind)
        assertEquals(
            listOf(McpFormChoice("Card", true), McpFormChoice("Bow", false)),
            extras.choices
        )
        assertEquals(true, extras.many)
        assertEquals(1, form.below)
    }

    @Test
    fun `a text cut short is only written again`() {
        val cut = McpFormField.parse(
            Json.parseToJsonElement(
                """{"label": "Name", "current": true, "kind": "text",
                "value": "The big spring …", "cut": true}"""
            ).jsonObject
        )
        assertEquals(true, cut.cut)
        assertEquals("", cut.written)
        assertEquals("Spring", McpFormField("Name", value = "Spring").written)
    }

    @Test
    fun `a longer list says how many choices are out of sight`() {
        val field = McpFormField.parse(
            Json.parseToJsonElement(
                """{"label": "Country", "current": true, "kind": "list", "choicesAbove": 25,
                "choicesBelow": 8, "choices": [{"label": "Norway"}]}"""
            ).jsonObject
        )
        assertEquals(listOf(25, 8), listOf(field.choicesAbove, field.choicesBelow))
        assertEquals(0, order.mcpForm!!.current!!.choicesBelow)
    }

    @Test
    fun `a notice, and a list over its way on, are dialogs`() {
        val notice = parse(
            """{"id": "n", "question": "Claude is in auto mode", "notice": true,
            "options": [{"key": "1", "label": "Stay"}, {"key": "2", "label": "Leave"}]}"""
        )!!
        assertEquals(true, notice.notice)
        assertEquals(false, order.notice)
        val servers = parse(
            """{"id": "s", "question": "1 new MCP server found",
            "options": [{"key": "1", "label": "inventory", "checked": true}],
            "submit": {"key": "s", "label": "Enable selected"}}"""
        )!!
        assertEquals("Enable selected", servers.submit?.label)
    }

    @Test
    fun `a dialog with neither options nor a form is none`() {
        assertNull(parse("""{"id": "x", "question": "?", "details": [], "options": []}"""))
    }

    @Test
    fun `the rest of a prompt's lines come as more`() {
        val prompt = parse(
            """{"id": "p", "question": "Do you want to proceed?", "details": ["Tool use"],
            "more": ["Ask the user: What is your favourite colour?"],
            "options": [{"key": "1", "label": "Yes", "typed": false},
                        {"key": "2", "label": "No", "typed": false}]}"""
        )!!
        assertEquals(listOf("Ask the user: What is your favourite colour?"), prompt.more)
        assertEquals(emptyList<String>(), order.more)
    }

    @Test
    fun `each action counts the keys it types, for how long the Mac takes`() {
        val form = order.mcpForm!!
        assertEquals(5, McpFormAction.Accept.keys(form))
        assertEquals(3, McpFormAction.Field(0).keys(form))
        assertEquals(1, McpFormAction.Text("Bo").keys(form.copy(fields = emptyList())))
    }
}
