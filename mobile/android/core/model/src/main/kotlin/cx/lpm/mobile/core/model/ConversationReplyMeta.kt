package cx.lpm.mobile.core.model

/**
 * What a finished turn's reply ran on and took, said beside its actions: from its
 * prompt's `turn` and when the reply came (the desktop's conversation/replyMeta.ts).
 * [at]: when the reply was written, in Unix milliseconds.
 */
data class ConversationReplyMeta(val turn: ConversationTurnStats?, val at: Long?) {
    /**
     * "Fable 5.2", "High", "18k tokens", "$0.42", "8:05 PM", each left out when unknown.
     * [options] are the Mac's agents, for Codex's model and the levels' names; [clock]
     * words a time.
     */
    fun parts(
        provider: String,
        options: List<AgentOption>? = null,
        clock: (Long) -> String
    ): List<String> = tagged(provider, options, clock).map { it.text }

    /** The [parts], each with the reply footer item that says it. */
    fun tagged(
        provider: String,
        options: List<AgentOption>? = null,
        clock: (Long) -> String
    ): List<Part> = buildList {
        val model = turn?.model.orEmpty()
        if (model.isNotEmpty()) {
            add(Part(ReplyFooterItem.MODEL, modelName(provider, model, options)))
        }
        val effort = turn?.effort.orEmpty()
        if (effort.isNotEmpty()) {
            add(Part(ReplyFooterItem.EFFORT, effortName(provider, model, effort, options)))
        }
        val output = turn?.tokens?.outputTokens ?: 0
        if (output > 0) add(Part(ReplyFooterItem.TOKENS, tokensLabel(output)))
        val cost = turn?.let { cost(provider, it) }
        if (cost != null && cost > 0) add(Part(ReplyFooterItem.COST, formatCost(cost)))
        at?.let { add(Part(ReplyFooterItem.TIME, clock(it))) }
    }

    data class Part(val item: ReplyFooterItem, val text: String)

    companion object {
        /** Null when there's nothing to say: a reply with no time and a prompt that names no turn. */
        fun of(prompt: ConversationItem?, reply: List<ConversationItem>): ConversationReplyMeta? {
            val last = reply.lastOrNull() ?: return null
            val turn = prompt?.takeIf { it.opensTurn }?.turn
            if (turn == null && last.at == null) return null
            return ConversationReplyMeta(turn, last.at)
        }

        /** What a turn's tokens would cost at API prices, as the Stats screen prices them. */
        fun cost(provider: String, turn: ConversationTurnStats): Double? {
            val tokens = turn.tokens ?: return null
            if (turn.model.isEmpty()) return null
            return estimateModelCost(tokens, turn.model, provider, turn.fast)
        }

        private fun modelName(
            provider: String,
            model: String,
            options: List<AgentOption>?
        ): String {
            if (provider == "codex") return option(options, provider, model)?.label ?: model
            return claudeModelName(model).ifEmpty { model }
        }

        private fun effortName(
            provider: String,
            model: String,
            effort: String,
            options: List<AgentOption>?
        ): String {
            val value = if (provider == "codex") model else claudeModelValue(model)
            option(options, provider, value)?.efforts?.firstOrNull { it.value == effort }?.let {
                return it.label
            }
            return if (effort ==
                "xhigh"
            ) {
                "Extra High"
            } else {
                effort.replaceFirstChar { it.uppercase() }
            }
        }

        private fun option(
            options: List<AgentOption>?,
            provider: String,
            model: String
        ): AgentModelOption? =
            options?.firstOrNull { it.id == provider }?.models?.firstOrNull { it.value == model }
    }
}

private val claudeName =
    Regex("""claude-(fable|opus|sonnet|haiku)((?:-\d{1,2}(?!\d))*)""", RegexOption.IGNORE_CASE)
private val claudeFamily = Regex("""claude-(fable|opus|sonnet|haiku)\b""", RegexOption.IGNORE_CASE)

/**
 * A model id as Claude names it on screen: "claude-fable-5-2" is "Fable 5.2",
 * "claude-haiku-4-5-20251001" "Haiku 4.5". Version parts are one or two digits, so a date
 * suffix is never read as one. "" for an id naming no family.
 */
fun claudeModelName(model: String): String {
    val match = claudeName.find(model) ?: return ""
    val family = match.groupValues[1]
    val version = match.groupValues[2].split("-").filter { it.isNotEmpty() }.joinToString(".")
    val name = family.take(1).uppercase() + family.drop(1).lowercase()
    return if (version.isEmpty()) name else "$name $version"
}

/** The family a Claude model id names, as its model menu's value: "fable". */
fun claudeModelValue(model: String): String =
    claudeFamily.find(model)?.groupValues?.get(1)?.lowercase().orEmpty()
