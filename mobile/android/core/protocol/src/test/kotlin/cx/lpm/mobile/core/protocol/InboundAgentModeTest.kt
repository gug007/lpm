package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AgentModeOption
import cx.lpm.mobile.core.model.ConversationMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class InboundAgentModeTest {
    private val plan = AgentModeOption("plan", "Plan First")
    private val ask = AgentModeOption("default", "Ask First")

    @Test
    fun `an agent's modes come with it`() {
        val reply = Inbound.parse(
            """{"t":"agentOptions","agents":[{"id":"gemini","label":"Gemini","models":[],
                "modes":[{"value":"","label":"Default"},{"value":"plan","label":"Plan First"}]},
                {"id":"codex","label":"Codex","models":[]}]}"""
        ) as Inbound.AgentOptions
        assertEquals(listOf(AgentModeOption("", "Default"), plan), reply.agents.first().modes)
        assertEquals(emptyList<AgentModeOption>(), reply.agents.last().modes)
    }

    @Test
    fun `a frame says the mode, or that it can't`() {
        fun mode(extra: String): ConversationMode? {
            val frame = Inbound.parse(
                """{"t":"conversation","id":"t1","ok":true,"reset":false,"items":[]$extra}"""
            )
            return (frame as ConversationPush).update.mode
        }
        assertEquals(
            ConversationMode(plan, listOf(ask, plan)),
            mode(
                ""","mode":{"value":"plan","label":"Plan First","choices":[
                    {"value":"default","label":"Ask First"},
                    {"value":"plan","label":"Plan First"}]}"""
            )
        )
        assertNull(mode(""))
        assertNull(mode(""","mode":{"label":"Plan First"}"""))
    }

    @Test
    fun `a switch says where it ended, or why it didn't`() {
        assertEquals(
            Inbound.AgentMode("r-1", ConversationMode(plan, emptyList()), null),
            Inbound.parse(
                """{"t":"setAgentMode","ok":true,"reqId":"r-1",
                    "mode":{"value":"plan","label":"Plan First"}}"""
            )
        )
        assertEquals(
            Inbound.AgentMode("r-2", null, "Claude is asking something."),
            Inbound.parse(
                """{"t":"setAgentMode","ok":false,"reqId":"r-2",
                    "error":"Claude is asking something."}"""
            )
        )
    }
}
