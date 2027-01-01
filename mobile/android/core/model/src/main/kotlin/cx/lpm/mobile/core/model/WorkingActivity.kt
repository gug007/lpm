package cx.lpm.mobile.core.model

/**
 * What the agent is at in its live turn, as the desktop's Working line reads it
 * (conversation/activity.ts): thinking while its newest entry is a thought, else its
 * newest call still running ("Running npm test"). Null when neither says.
 */
data class WorkingActivity(
    val verb: String,
    val subject: String = "",
    val code: Boolean = false,
    /** It's a command, whose own row says how long it has run. */
    val command: Boolean = false
) {
    companion object {
        private val Thinking = WorkingActivity("Thinking")

        /** Claude sums up the conversation, which only its screen says ([ConversationHeld]). */
        val Compacting = WorkingActivity("Compacting", "the conversation to free up context")

        fun of(items: List<ConversationItem>): WorkingActivity? {
            if (items.lastOrNull()?.tool?.isThought == true) return Thinking
            val tool = ConversationAsk.waitingStep(items)?.tool ?: return null
            if (tool.isThought) return Thinking
            if (tool.agent != null) return waitingOnAgents(items, tool.subject)
            return WorkingActivity(tool.verb, tool.subject, tool.code, tool.what == "run")
        }

        /** Claude only waits while its agents work: "Waiting on 3 agents", or on the one. */
        private fun waitingOnAgents(
            items: List<ConversationItem>,
            subject: String
        ): WorkingActivity {
            var n = 0
            for (item in items.asReversed()) {
                if (item.startsTurn) break
                val tool = item.tool ?: continue
                val run = tool.agent
                if (run != null && !run.ended && tool.state == ConversationTool.State.Running) n++
            }
            val on = when {
                n > 1 -> "on $n agents"
                subject.isEmpty() -> "on an agent"
                else -> "on $subject"
            }
            return WorkingActivity("Waiting", on)
        }

        /**
         * What the live turn has written so far, as the terminal's "↓ 7.1k tokens" counts
         * it: kept on the entry that opened the turn, null until then.
         */
        fun tokens(items: List<ConversationItem>): Long? =
            items.lastOrNull { it.startsTurn }?.turn?.tokens?.outputTokens
                ?.takeIf { it > 0 }
    }
}
