package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A Claude run writing a commit message or PR text that stopped at its account's limit
 * (iOS `AILimitReply`), as the Mac's reply carries it (PROTOCOL.md, Claude limits on AI
 * writing), with the other agents the Mac has.
 */
data class AILimitReply(val stop: LimitStop, val agents: List<String>) {
    /** One of the strip's ways on: its button's label and how the run is sent again. */
    data class Choice(val label: String, val retry: AIRetry)

    /**
     * The strip's one button: the account with room, a Claude model the limit leaves
     * open, or once every account is out, the first other agent.
     */
    fun primary(verb: String, pinned: Boolean): Choice? {
        if (stop.kind == "model") {
            val (value, label) = AIRetry.otherModel(after = stop.model)
            return Choice("$verb with $label", AIRetry(model = value, by = "Claude $label"))
        }
        stop.offer?.let { offer ->
            val once = if (pinned) " once" else ""
            return Choice(
                "$verb on ${offer.label}$once",
                AIRetry(account = offer.account, by = offer.label)
            )
        }
        val agent = agents.firstOrNull() ?: return null
        val name = AIRetry.agentName(agent)
        return Choice("$verb with $name", AIRetry(agent = agent, by = name))
    }

    /** The line under the headline. */
    fun detail(now: Double, pinned: Boolean): String {
        if (stop.kind == "model") return "This account still works with other models."
        val offer = stop.offer
        if (offer != null && pinned) {
            return "This project always uses ${stop.accountLabel}. " +
                "${offer.label} has room for just this one."
        }
        return stop.detail(now)
    }

    companion object {
        /** The reply's `limit` and `agents`; null when it didn't stop at a limit. */
        fun parse(o: JsonObject): AILimitReply? {
            val stop = LimitStop.parse(o.obj("limit")) ?: return null
            return AILimitReply(stop, o.strings("agents").orEmpty())
        }
    }
}

/**
 * How a stopped run is sent again (iOS `AIRetry`): on another account, or with another
 * agent or Claude model. [by] is who writes it ("Personal", "Codex").
 */
data class AIRetry(
    val account: String? = null,
    val agent: String? = null,
    val model: String? = null,
    val by: String
) {
    companion object {
        fun agentName(cli: String): String =
            HandoffAgent.ALL.firstOrNull { it.cli == cli }?.name ?: cli

        /** Another Claude model after one model's weekly limit: its value and name. */
        fun otherModel(after: String?): Pair<String, String> {
            val name = after.orEmpty().lowercase()
            return if (name == "opus" || name == "fable") "sonnet" to "Sonnet" else "opus" to "Opus"
        }
    }
}

/** Who wrote a result after its first run stopped at a limit (iOS `AIRetried`). */
data class AIRetried(val by: String, val onAccount: Boolean) {
    val text: String get() = "Written ${if (onAccount) "on" else "with"} $by"

    companion object {
        /** The Mac's `retried`, when its settings tried a stopped run again. */
        fun parse(o: JsonObject?): AIRetried? {
            o ?: return null
            o.string("label")?.takeIf { it.isNotEmpty() }?.let { return AIRetried(it, true) }
            val agent = o.string("agent")?.takeIf { it.isNotEmpty() } ?: return null
            return AIRetried(AIRetry.agentName(agent), false)
        }

        fun of(retry: AIRetry): AIRetried = AIRetried(retry.by, retry.account != null)
    }
}
