package cx.lpm.mobile.core.model

/** One model of the Stats screen's list (iOS `UsageModelRow`, the desktop's `modelRows.ts`). */
data class UsageModelRow(
    val name: String,
    val provider: String,
    val tokens: Long,
    /** Of every model's tokens together. */
    val share: Double,
    /** At API list prices; null when lpm has no price for it. */
    val cost: Double?
)

private val dateSuffix = Regex("""[-@](\d{8}|\d{4}-\d{2}-\d{2})(?!\d)""")
private val olderClaude = Regex("""claude-(\d+(?:-\d+)?)-([a-z]+)""", RegexOption.IGNORE_CASE)
private val gpt = Regex("""gpt-(\d+(?:\.\d+)*)((?:-[a-z]+)*)""", RegexOption.IGNORE_CASE)

/**
 * A logged model id as people know the model: "claude-haiku-4-5-20251001" is "Haiku 4.5",
 * "gpt-5.6-sol" is "GPT-5.6 Sol". Anything else keeps its id.
 */
fun usageModelName(model: String): String {
    val id = model.replaceFirst(dateSuffix, "")
    return claudeModelName(id).ifEmpty { olderClaudeName(id) ?: gptName(id) ?: id }
}

/** Ids from before Claude 4 name the version first: "claude-3-5-sonnet". */
private fun olderClaudeName(id: String): String? = olderClaude.find(id)?.let {
    "${titled(it.groupValues[2])} ${it.groupValues[1].replace('-', '.')}"
}

/** "gpt-5.1-codex-max" is "GPT-5.1 Codex Max". */
private fun gptName(id: String): String? = gpt.matchEntire(id)?.let {
    val words = it.groupValues[2].split("-").filter(String::isNotEmpty).map(::titled)
    (listOf("GPT-${it.groupValues[1]}") + words).joinToString(" ")
}

private fun titled(word: String): String = word.take(1).uppercase() + word.drop(1).lowercase()

/**
 * The models in view, the one that cost the most first. One without a price is placed by
 * the stand-in rate the total counts it at.
 */
fun usageModelRows(models: List<UsageBreakdown>): List<UsageModelRow> {
    val used = models.filter { it.tokens.totalTokens > 0 }
    val total = maxOf(1L, used.sumOf { it.tokens.totalTokens })
    return used
        .groupBy { it.provider.orEmpty() to usageModelName(it.key) }
        .map { (key, parts) ->
            val tokens = parts.sumOf { it.tokens.totalTokens }
            val estimate = parts.sumOf {
                estimateModelCost(it.tokens, it.key, it.provider, it.fast, it.longContext)
            }
            estimate to UsageModelRow(
                name = key.second,
                provider = key.first,
                tokens = tokens,
                share = tokens.toDouble() / total,
                cost = estimate.takeIf { parts.all { part -> hasListedRate(part.key) } }
            )
        }
        .sortedWith(
            compareByDescending<Pair<Double, UsageModelRow>> { it.first }
                .thenByDescending { it.second.tokens }
                .thenBy { it.second.name }
        )
        .map { it.second }
}
