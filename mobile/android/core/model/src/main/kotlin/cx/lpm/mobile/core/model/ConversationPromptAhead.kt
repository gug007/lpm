package cx.lpm.mobile.core.model

/**
 * The phone can have a new prompt a moment before the agent's status tells of the turn
 * it starts (iOS `ConversationPromptAhead`). Until that status changes, the prompt is
 * taken as waiting on its answer rather than left as the turn before it ended. Not the
 * prompt the conversation opened on, which may never have been answered.
 */
class ConversationPromptAhead {
    /** The newest entry once the list first came in: "" when it came in empty. */
    private var openedOn: String? = null
    private var heard: Pair<String, String?>? = null

    fun read(items: List<ConversationItem>, loaded: Boolean, agent: ProjectAgentRow?): Boolean {
        if (!loaded) return false
        val opened = openedOn ?: run {
            openedOn = items.lastOrNull()?.id ?: ""
            return false
        }
        val last = items.lastOrNull()?.takeIf { it.isPrompt && it.id != opened } ?: return false
        val told = agent?.let { "${it.state}:${it.since ?: -1}:${it.until ?: -1}" }
        if (heard?.first != last.id) heard = last.id to told
        if (agent == null || agent.state == AgentState.Working) return false
        return heard?.second == told
    }
}
