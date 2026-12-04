package cx.lpm.mobile.core.model

/**
 * Where a turn the reader stopped had got to: its to-dos, the files it had edited and
 * what it was about to do, said under the stop. The desktop's conversation/stopRecap.ts.
 */
data class ConversationStopRecap(
    /** The stop. */
    val notice: ConversationItem,
    /** The prompt the turn answered, which undoing goes back to before. */
    val prompt: ConversationItem?,
    /** To-dos done, of how many. */
    val todos: Todos?,
    /** The to-do it was on, or the first it hadn't started. */
    val next: String?,
    val changes: ConversationChanges?
) {
    data class Todos(val done: Int, val total: Int)

    companion object {
        /**
         * The recap of a [turn] that ends in the reader's stop, when it had done anything
         * to recap: a to-do list or an edit.
         */
        fun of(turn: List<ConversationItem>): ConversationStopRecap? {
            val notice = turn.lastOrNull() ?: return null
            val kind = (notice.kind as? ConversationItem.Kind.Notice)?.notice
            if (kind != ConversationNoticeKind.Interrupted) return null
            val list = turn.lastOrNull { !it.tool?.todos.isNullOrEmpty() }?.tool?.todos
            val changes = ConversationChanges.of(turn, least = 1)
            if (list == null && changes == null) return null
            val next = list?.firstOrNull { it.state == ConversationTodo.State.Active }
                ?: list?.firstOrNull { it.state == ConversationTodo.State.Pending }
            return ConversationStopRecap(
                notice = notice,
                prompt = turn.first().takeIf { it.isPrompt },
                todos = list?.let { todos ->
                    Todos(todos.count { it.state == ConversationTodo.State.Done }, todos.size)
                },
                next = next?.text,
                changes = changes
            )
        }
    }
}
