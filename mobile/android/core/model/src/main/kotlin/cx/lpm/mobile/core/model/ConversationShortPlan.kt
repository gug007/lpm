package cx.lpm.mobile.core.model

/**
 * A long plan while the agent works through it: how many items are [done], the one it's on
 * and the two after it, and how many of the rest are [left] out, all of them [after] those
 * shown or not (the desktop's conversation/shortPlan.ts).
 */
data class ConversationShortPlan(
    val done: Int,
    val next: List<ConversationTodo>,
    val left: Int,
    val after: Boolean
) {
    companion object {
        /** A plan with more items than this is cut to what matters now. */
        private const val SHORT_FROM = 6
        private const val AHEAD = 3

        /** Null for a plan short enough to show whole, or done. */
        fun of(todos: List<ConversationTodo>): ConversationShortPlan? {
            if (todos.size <= SHORT_FROM) return null
            val rest = todos.filter { it.state != ConversationTodo.State.Done }
            if (rest.isEmpty()) return null
            val at = maxOf(0, rest.indexOfFirst { it.state == ConversationTodo.State.Active })
            val next = rest.drop(at).take(AHEAD)
            return ConversationShortPlan(
                done = todos.size - rest.size,
                next = next,
                left = rest.size - next.size,
                after = at == 0
            )
        }
    }
}
