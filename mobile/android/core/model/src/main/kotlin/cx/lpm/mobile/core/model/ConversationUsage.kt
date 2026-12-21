package cx.lpm.mobile.core.model

import java.util.Locale
import kotlinx.serialization.json.JsonObject

/**
 * How full an agent's context window is after its newest reply (PROTOCOL.md,
 * ConversationUsage): [used] tokens of a [window], the whole percent [left], and what
 * the session has cost where Claude Code's status line says.
 */
data class ConversationUsage(
    val used: Long,
    val window: Long,
    val left: Int,
    /** US dollars. */
    val cost: Double? = null
) {
    val isLow: Boolean get() = left < LOW

    /** "61k of 200k tokens". */
    val tokens: String get() = "${tokenCount(used)} of ${tokenCount(window)} tokens"

    companion object {
        /** Under this much left the meter turns amber: the agent compacts soon. */
        const val LOW = 20

        fun parse(o: JsonObject): ConversationUsage? {
            val used = o.numberLong("used") ?: return null
            val window = o.numberLong("window") ?: return null
            val left = o.int("left") ?: return null
            return ConversationUsage(used, window, left, o.number("cost"))
        }
    }
}

/**
 * The model and level that answered a prompt, and the tokens its replies used, added up
 * as the turn goes (PROTOCOL.md, TurnStats).
 */
data class ConversationTurnStats(
    /** As the transcript names it: "claude-fable-5-2", "gpt-6.1-sol". */
    val model: String = "",
    val effort: String = "",
    val tokens: UsageTokens? = null,
    /** A Claude turn on fast mode. */
    val fast: Boolean = false
) {
    companion object {
        fun parse(o: JsonObject): ConversationTurnStats = ConversationTurnStats(
            model = o.string("model").orEmpty(),
            effort = o.string("effort").orEmpty(),
            tokens = o.obj("tokens")?.let(UsageTokens::parse),
            fast = o.bool("fast") ?: false
        )
    }
}

/**
 * A conversation's context meter: how full its agent's window is, and which agent it
 * is, for the card that says the rest. [provider]: "claude" or "codex": OpenCode says no
 * window. [codexAccount]: the Codex account the conversation's tab runs as, when the Mac
 * says.
 */
data class ConversationMeter(
    val usage: ConversationUsage,
    val provider: String,
    val codexAccount: String? = null
) {
    /** The agent as the card names it. */
    val agent: String get() = if (provider == "codex") "Codex" else "Claude"

    /**
     * How much of the plan's week the agent's account has used: a Codex tab's own
     * account, else the freshest reading of [snapshot] for the agent.
     */
    fun weeklyUsed(snapshot: LimitsSnapshot?): Double? {
        val reading = if (provider == "codex" && codexAccount != null) {
            snapshot?.entries?.get(limitsKey(provider, codexAccount))
        } else {
            snapshot?.entries?.values?.filter { it.provider == provider }
                ?.maxByOrNull { it.updatedAt }
        }
        return reading?.weekly?.usedPercent?.takeIf { it.isFinite() }
    }
}

/** "18k tokens". */
fun tokensLabel(n: Long): String = "${tokenCount(n)} tokens"

/** "950", "1.8k", "61k", "1.2M". */
fun tokenCount(n: Long): String = when {
    n < 1000 -> "$n"
    n < 1_000_000 -> String.format(Locale.ROOT, if (n < 10_000) "%.1fk" else "%.0fk", n / 1000.0)
    else -> String.format(Locale.ROOT, "%.1fM", n / 1_000_000.0)
}

/** A turn's or a session's cost: "$0.42", or "<$0.01" for less than a cent. */
fun formatCost(usd: Double): String =
    if (usd < 0.005) "<$0.01" else String.format(Locale.ROOT, "$%.2f", usd)
