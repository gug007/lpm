package cx.lpm.mobile.core.model

/**
 * A plan the agent put up for approval: where it stands, and whether it's long enough to
 * show its start first. iOS `ConversationProposal`, the desktop's
 * src/conversation/proposal.ts.
 */
object ConversationProposal {
    enum class State { Waiting, Approved, Declined }

    /** Plans longer than this many lines show their start, and open whole on asking. */
    const val HELD_LINES = 6

    /**
     * Waiting on the reader while the agent's turn is still on, approved once the agent
     * went ahead with it, and otherwise turned down or left behind.
     */
    fun state(tool: ConversationTool, live: Boolean): State = when {
        tool.state == ConversationTool.State.Done -> State.Approved
        tool.state == ConversationTool.State.Running && live -> State.Waiting
        else -> State.Declined
    }

    fun held(plan: String): Boolean = plan.split("\n").size > HELD_LINES
}
