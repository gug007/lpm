package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The desktop's conversation/replyMeta.test.ts, and the context meter's reading. */
class ConversationReplyMetaTest {
    private fun obj(json: String) = Json.parseToJsonElement(json).jsonObject

    private fun turn(json: String) = ConversationTurnStats.parse(obj(json))

    private val clock = { at: Long -> "at $at" }

    @Test
    fun `says the model, level, tokens, cost and time`() {
        val tokens = """{"inputTokens":1201000,"cachedInputTokens":1200000,""" +
            """"cacheReadInputTokens":1200000,"outputTokens":18400,"totalTokens":1219400}"""
        val meta = ConversationReplyMeta(
            turn("""{"model":"claude-fable-5-2","effort":"high","tokens":$tokens}"""),
            1_800_000_000_000
        )
        val parts = meta.parts("claude", clock = clock)
        assertEquals(5, parts.size)
        assertEquals(listOf("Fable 5.2", "High", "18k tokens"), parts.take(3))
        assertTrue(parts[3], Regex("""^\$\d+\.\d\d$""").matches(parts[3]))
        assertEquals("at 1800000000000", parts[4])
    }

    @Test
    fun `names any maker's model OpenCode runs, with no cost`() {
        fun parts(model: String) = ConversationReplyMeta(
            turn("""{"model":"$model","effort":"high","tokens":{"outputTokens":18400}}"""),
            null
        ).parts("opencode", clock = clock)
        assertEquals(listOf("Fable 5.2", "High", "18k tokens"), parts("claude-fable-5-2"))
        assertEquals(listOf("big-pickle", "High", "18k tokens"), parts("big-pickle"))
    }

    @Test
    fun `leaves out what the turn doesn't say`() {
        assertEquals(
            emptyList<String>(),
            ConversationReplyMeta(turn("{}"), null).parts("codex", clock = clock)
        )
        assertEquals(
            listOf("gpt-6-astra"),
            ConversationReplyMeta(turn("""{"model":"gpt-6-astra"}"""), null)
                .parts("codex", clock = clock)
        )
        val reply = ConversationItem.parse(obj("""{"id":"t","kind":"text","text":"t"}"""))!!
        assertNull(ConversationReplyMeta.of(null, listOf(reply)))
    }

    @Test
    fun `names models and levels as the Mac's menus do`() {
        val options = listOf(
            AgentOption.parse(
                obj(
                    """{"id":"codex","label":"Codex","models":[{"value":"gpt-6.1-sol",""" +
                        """"label":"GPT-6.1 Sol","efforts":[{"value":"xhigh","label":"Extra High"}]}]}"""
                )
            )
        )
        val meta = ConversationReplyMeta(turn("""{"model":"gpt-6.1-sol","effort":"xhigh"}"""), null)
        assertEquals(
            listOf("GPT-6.1 Sol", "Extra High"),
            meta.parts("codex", options, clock)
        )
        assertEquals(
            listOf("Opus 5.5", "Extra High"),
            ConversationReplyMeta(turn("""{"model":"claude-opus-5-5","effort":"xhigh"}"""), null)
                .parts("claude", clock = clock)
        )
        assertEquals("Haiku 4.5", claudeModelName("claude-haiku-4-5-20251001"))
        assertEquals("fable", claudeModelValue("claude-fable-5-2"))
        assertEquals("mythos", claudeModelValue("claude-mythos-5-2"))
        assertEquals("Mythos 5.2", claudeModelName("claude-mythos-5-2[1m]"))
        assertEquals("", claudeModelName("anthropic.claude-v2"))
    }

    @Test
    fun `counts tokens short`() {
        assertEquals("950", tokenCount(950))
        assertEquals("1.8k", tokenCount(1840))
        assertEquals("61k", tokenCount(61_234))
        assertEquals("1.2M", tokenCount(1_200_000))
        assertEquals("<$0.01", formatCost(0.004))
        assertEquals("$0.42", formatCost(0.421))
    }

    @Test
    fun `reads the context's fill`() {
        val usage = ConversationUsage.parse(
            obj("""{"used":61234,"window":200000,"left":70,"cost":0.42}""")
        )
        assertEquals(ConversationUsage(61_234, 200_000, 70, 0.42), usage)
        assertEquals("61k of 200k tokens", usage?.tokens)
        assertFalse(usage!!.isLow)
        assertTrue(ConversationUsage(170_000, 200_000, 15).isLow)
        assertNull(ConversationUsage.parse(obj("""{"used":1,"window":2}""")))
    }
}
