package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** What a tall Agents widget asks and how its answers settle (iOS `AgentWidgetAskTests`). */
class AgentWidgetAskTest {
    private val ask = AgentWidgetAsk(
        id = "d1",
        ts = 7,
        question = "Which database?",
        options = listOf(
            AgentWidgetAsk.Option(AgentWidgetAsk.Action.Pick, "1", "Postgres"),
            AgentWidgetAsk.Option(AgentWidgetAsk.Action.Pick, "2", "SQLite")
        )
    )

    private fun row(ask: AgentWidgetAsk?, answered: Boolean = false, since: Long = 7) =
        AgentWidgetRow(
            project = "shop",
            key = "claude_code_s1",
            terminalId = "t",
            title = "Cart",
            state = AgentState.NeedsYou,
            since = since,
            ask = ask,
            answered = answered
        )

    private val macs = listOf(AgentWidgetMac("mac", listOf(row(ask))))
    private val pressed = AgentWidgetAnswer.of(ask.options[1], AgentWidgetItem("mac", row(ask)))!!

    private fun read(dialog: String) = AgentDialogRead.parse(
        Json.parseToJsonElement(
            """{"project":"shop","terminalId":"t","key":"claude_code_s1","ts":7,"dialog":$dialog}"""
        ).jsonObject
    )

    @Test
    fun `a dialog read off the terminal offers its plain options`() {
        val ask = AgentWidgetAsk.of(
            read(
                """{"id":"d3","question":"Update the badge?","options":[
                {"key":"1","label":"Yes"},{"key":"2","label":"Not now"},
                {"key":"3","label":"Type something.","typed":true,"input":true}]}"""
            )
        )
        assertNotNull(ask)
        assertEquals(listOf("1", "2"), ask?.options?.map { it.key })
        assertTrue(ask?.written == true)
    }

    @Test
    fun `a question the terminal shows only part of says how much is missing`() {
        val ask = AgentWidgetAsk.of(
            read(
                """{"id":"d3","question":"Proceed?","details":["Bash command","npm test"],
                "more":["Runs the whole suite"],"folded":4,"options":[
                {"key":"1","label":"Yes"},{"key":"2","label":"No"}]}"""
            )
        )
        assertEquals("Bash command\nnpm test\n… 5 more lines", ask?.details)
    }

    @Test
    fun `a form or a pick-many question needs the chat`() {
        val options = """"options":[{"key":"1","label":"A"},{"key":"2","label":"B"}]"""
        assertNull(
            AgentWidgetAsk.of(
                read("""{"id":"f",$options,"tabs":[{"label":"One","current":true}]}""")
            )
        )
        assertNull(
            AgentWidgetAsk.of(
                read(
                    """{"id":"m","options":[{"key":"1","label":"A","checked":false},
                    {"key":"2","label":"B","checked":true}]}"""
                )
            )
        )
    }

    @Test
    fun `an answer stands only for what the widget shows`() {
        assertEquals("d1", pressed.dialog)
        assertEquals("2", pressed.option)
        assertTrue(macs.offers(pressed))
        assertFalse(macs.offers(pressed.copy(option = "3")))
        assertFalse(macs.offers(pressed.copy(terminalId = "other")))
        assertFalse(listOf(AgentWidgetMac("mac", listOf(row(null)))).offers(pressed))
    }

    @Test
    fun `the row says how the answer went`() {
        val sent = macs.settled(pressed, AgentWidgetAnswer.Outcome.Sent, now = 99)[0].rows[0]
        assertNull(sent.ask)
        assertEquals(AgentState.Working, sent.state)
        assertEquals(99L, sent.since)

        val refused = macs.settled(
            pressed,
            AgentWidgetAnswer.Outcome.Refused("The question changed."),
            now = 99
        )[0].rows[0]
        assertEquals(emptyList<AgentWidgetAsk.Option>(), refused.ask?.options)
        assertEquals("The question changed.", refused.ask?.error)

        val unreachable = macs.settled(
            pressed,
            AgentWidgetAnswer.Outcome.Unreachable("Couldn't reach Mac."),
            now = 99
        )[0].rows[0]
        assertEquals(2, unreachable.ask?.options?.size)
        assertEquals(AgentState.NeedsYou, unreachable.state)
    }

    @Test
    fun `the clear after an answer keeps the agent listed`() {
        val kept = listOf(row(null, answered = true)).withdrawing { true }
        assertEquals(1, kept.size)
        assertFalse(kept[0].answered)
        assertEquals(emptyList<AgentWidgetRow>(), kept.withdrawing { true })
    }

    @Test
    fun `the live list keeps a question only for the same wait`() {
        fun live(since: Long) = AgentWidgetMac("mac", listOf(row(null, since = since)))
        assertEquals(ask, live(7).keepingAsks(macs[0]).rows[0].ask)
        assertNull(live(8).keepingAsks(macs[0]).rows[0].ask)
    }
}
