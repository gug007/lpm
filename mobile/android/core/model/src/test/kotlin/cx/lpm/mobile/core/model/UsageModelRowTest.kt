package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class UsageModelRowTest {
    private fun used(key: String, total: Long, provider: String = "claude", fast: Boolean = false) =
        UsageBreakdown(key, key, 1, UsageTokens(total, 0, 0, 0, 0, 0, 0, total), provider, fast)

    @Test
    fun `models are named as people know them`() {
        val names = mapOf(
            "claude-fable-5-2" to "Fable 5.2",
            "claude-haiku-4-5-20251001" to "Haiku 4.5",
            "claude-opus-4@20250514" to "Opus 4",
            "claude-3-5-sonnet-20241022" to "Sonnet 3.5",
            "claude-3-opus-20240229" to "Opus 3",
            "gpt-5.6-sol" to "GPT-5.6 Sol",
            "gpt-5.4-mini" to "GPT-5.4 Mini",
            "gpt-5-2025-08-07" to "GPT-5",
            "gpt-5.1-codex-max" to "GPT-5.1 Codex Max"
        )
        names.forEach { (id, name) -> assertEquals(name, usageModelName(id)) }
    }

    @Test
    fun `an unreadable id stays as it is`() {
        listOf("glm-4.6", "o3", "Unknown model", "Multiple models").forEach {
            assertEquals(it, usageModelName(it))
        }
    }

    @Test
    fun `a model's dated and fast usage add up, each at its own price`() {
        val models = listOf(
            used("claude-haiku-4-5-20251001", 1_000_000),
            used("claude-haiku-4-5", 2_000_000),
            used("claude-haiku-4-5", 1_000_000, fast = true)
        )
        val row = usageModelRows(models).single()
        assertEquals("Haiku 4.5", row.name)
        assertEquals(4_000_000, row.tokens)
        assertEquals(1.0, row.share, 0.0)
        val cost = models.sumOf { estimateModelCost(it.tokens, it.key, it.provider, it.fast) }
        assertEquals(cost, row.cost!!, 1e-9)
    }

    @Test
    fun `the model that cost the most comes first, whatever its share`() {
        val rows = usageModelRows(
            listOf(
                used("claude-haiku-4-5", 6_000_000),
                used("claude-fable-5", 3_000_000),
                used("gpt-5.6-sol", 1_000_000, "codex")
            )
        )
        assertEquals(listOf("Fable 5", "Haiku 4.5", "GPT-5.6 Sol"), rows.map { it.name })
        assertEquals(listOf(0.3, 0.6, 0.1), rows.map { it.share })
    }

    @Test
    fun `a model without a price has no cost, one that used nothing no row`() {
        val row = usageModelRows(listOf(used("glm-4.6", 1_000), used("claude-fable-5", 0))).single()
        assertEquals("glm-4.6", row.name)
        assertNull(row.cost)
    }
}
