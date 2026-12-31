package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ChatModel
import cx.lpm.mobile.core.model.ChatModelOption
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class InboundChatModelTest {
    private fun model(json: String) = (
        Inbound.parse("""{"t":"chatModel","ok":true,"reqId":"r","model":$json}""")
            as Inbound.ChatModelReply
        ).model

    @Test
    fun `reads what runs with what the menu lists`() {
        val read = model(
            """{"cli":"claude","model":"fable","label":"Fable 5.2","effort":"high",
                "effortLabel":"High","models":[{"value":"fable","label":"Fable 5.2"}],
                "more":[{"value":"haiku","label":"Haiku"}],
                "efforts":[{"value":"high","label":"High"}]}"""
        )
        assertEquals("Fable 5.2 · High", read?.summary)
        assertEquals(listOf(ChatModelOption("fable", "Fable 5.2")), read?.models)
        assertEquals(listOf(ChatModelOption("haiku", "Haiku")), read?.more)
        assertEquals("", model("""{"cli":"codex"}""")?.summary)
        assertNull(model("{}"))
    }

    @Test
    fun `a switch that didn't go through says why`() {
        assertEquals(
            Inbound.ChatModelReply("r-2", null, "Claude is asking something."),
            Inbound.parse(
                """{"t":"setChatModel","ok":false,"reqId":"r-2",
                    "error":"Claude is asking something."}"""
            )
        )
    }

    @Test
    fun `only codex waits for its turn to end, and neither switches over a question`() {
        val claude = ChatModel("claude")
        val codex = ChatModel("codex")
        assertTrue(claude.canSwitch(AgentState.Working))
        assertFalse(codex.canSwitch(AgentState.Working))
        assertTrue(codex.canSwitch(AgentState.Done))
        assertTrue(codex.canSwitch(null))
        listOf(claude, codex).forEach { assertFalse(it.canSwitch(AgentState.NeedsYou)) }
    }
}
