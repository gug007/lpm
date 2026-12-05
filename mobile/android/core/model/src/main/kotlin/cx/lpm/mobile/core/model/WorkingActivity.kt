package cx.lpm.mobile.core.model

/**
 * What the agent is at in its live turn, as the desktop's Working line reads it
 * (conversation/activity.ts): thinking while its newest entry is a thought, else its
 * newest call still running ("Running npm test"). Null when neither says.
 */
data class WorkingActivity(val verb: String, val subject: String = "", val code: Boolean = false) {
    companion object {
        private val Thinking = WorkingActivity("Thinking")

        fun of(items: List<ConversationItem>): WorkingActivity? {
            if (items.lastOrNull()?.tool?.isThought == true) return Thinking
            val tool = ConversationAsk.waitingStep(items)?.tool ?: return null
            if (tool.isThought) return Thinking
            return WorkingActivity(tool.verb, tool.subject, tool.code)
        }

        /**
         * What the live turn has written so far, as the terminal's "↓ 7.1k tokens" counts
         * it: kept on the entry that opened the turn, null until then.
         */
        fun tokens(items: List<ConversationItem>): Long? =
            items.lastOrNull { it.startsTurn }?.takeIf { it.opensTurn }?.turn?.tokens?.outputTokens
                ?.takeIf { it > 0 }
    }
}
