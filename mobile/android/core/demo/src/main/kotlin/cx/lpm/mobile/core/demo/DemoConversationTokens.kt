package cx.lpm.mobile.core.demo

// Demo Mode's turn stats and context meter (PROTOCOL.md, TurnStats and
// ConversationUsage), as the desktop's demo/agents/turnTokens.ts makes them: each
// prompt names the model that answers it, its tokens grow with each step after it,
// and every frame says how full the window is.

/** What a session holds before its first prompt: the system prompt and tools. */
private const val BASE_CONTEXT = 14_000

/** What Codex counts as its own, out of the meter's reach. */
private const val CODEX_BASELINE = 12_000

/** The model and level a demo tab's turns run on, as its transcript names them. */
internal fun DemoServer.demoTurn(id: String): Dict? = when (demoTerminal(id)?.cli) {
    "claude" -> mapOf("model" to "claude-fable-5-2", "effort" to "high")
    "codex" -> mapOf("model" to "gpt-6.1-sol", "effort" to "high")
    "opencode" -> mapOf("model" to "claude-fable-5-2", "effort" to "high")
    else -> null
}

/**
 * Counts the entry just added to [id]'s conversation on its turn's prompt, and gives the
 * prompt as it is now; null when there's none to count it on.
 */
internal fun DemoServer.demoCountStep(id: String): Dict? {
    val items = world.conversations[id] ?: return null
    val step = items.lastOrNull() ?: return null
    if (step["kind"] == "prompt") return null
    val at = items.indexOfLast { it["kind"] == "prompt" }
    if (at < 0) return null
    val turn = items[at].dict("turn") ?: return null
    val tokens = turn.dict("tokens").orEmpty()
    val counted = demoTokens(tokens, step, demoContext(items.dropLast(1)))
    items[at] = items[at] + ("turn" to (turn + ("tokens" to counted)))
    return items[at]
}

/** The context meter's reading for a demo tab, as the Mac's feed sends it. */
internal fun DemoServer.demoUsage(id: String): Dict? {
    val items = world.conversations[id]?.takeIf { it.isNotEmpty() } ?: return null
    val cli = demoTerminal(id)?.cli?.takeIf { it == "claude" || it == "codex" } ?: return null
    val window = if (cli == "codex") 258_400 else 200_000
    val used = minOf(demoContext(items), swiftRound(window * 0.97).toInt())
    if (cli == "codex") {
        val left = swiftRound((window - used).toDouble() / (window - CODEX_BASELINE) * 100).toInt()
        return mapOf("used" to used, "window" to window, "left" to minOf(100, left))
    }
    val left = swiftRound((window - used).toDouble() / window * 100).toInt()
    val cost = items.mapNotNull { it.dict("turn")?.dict("tokens") }
        .fold(0.0) { sum, tokens -> sum + demoCost(tokens) }
    val usage = mutableMapOf<String, Any?>("used" to used, "window" to window, "left" to left)
    if (cost > 0) usage["cost"] = cost
    return usage
}

/**
 * A turn's tokens once [step] is done: each re-reads the conversation from the cache and
 * writes a little, more for a step with words.
 */
private fun demoTokens(tokens: Dict, step: Dict, context: Int): Dict {
    val text = step.string("text").orEmpty().length
    val thought = step["what"] == "think"
    val tool = step["kind"] == "tool" && !thought
    val wrote = when {
        step["kind"] == "text" -> 220 + text.toDouble() / 3
        thought -> 480.0
        else -> 160.0
    }
    val fresh = if (tool) 1_400 else 300
    fun of(key: String) = tokens.int(key) ?: 0
    val output = of("outputTokens") + swiftRound(wrote).toInt()
    val read = of("cacheReadInputTokens") + context
    val input = of("inputTokens") + context + fresh
    return mapOf(
        "inputTokens" to input,
        "cachedInputTokens" to read,
        "cacheReadInputTokens" to read,
        "cacheCreationInputTokens" to of("cacheCreationInputTokens") + fresh,
        "cacheCreation1hInputTokens" to 0,
        "outputTokens" to output,
        "reasoningTokens" to 0,
        "totalTokens" to input + output
    )
}

/** How much of the window a demo conversation fills. */
private fun demoContext(items: List<Dict>): Int {
    var used = BASE_CONTEXT.toDouble()
    for (item in items) {
        val text = item.string("text").orEmpty().length.toDouble()
        used += when (item["kind"]) {
            "prompt" -> 40 + text / 3
            "text" -> 220 + text / 3
            else -> 1_560.0
        }
    }
    return swiftRound(used).toInt()
}

/**
 * What a demo turn's tokens cost at the demo model's API prices (Fable: $10 in, $12.50
 * cache write, $1 cache read and $50 out per million), as `stats` prices them.
 */
private fun demoCost(tokens: Dict): Double {
    val written = (tokens.int("cacheCreationInputTokens") ?: 0).toDouble()
    val read = (tokens.int("cacheReadInputTokens") ?: 0).toDouble()
    val fresh = maxOf(0.0, (tokens.int("inputTokens") ?: 0).toDouble() - written - read)
    val output = (tokens.int("outputTokens") ?: 0).toDouble()
    return (fresh * 10 + written * 12.5 + read * 1 + output * 50) / 1_000_000
}

/** Swift's `rounded()`: to the nearest whole number, a half away from zero. */
private fun swiftRound(value: Double): Long =
    if (value < 0) -Math.round(-value) else Math.round(value)
