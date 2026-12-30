package cx.lpm.mobile.feature.terminal.composer

/** What the toast says of words of the chat picked for a to-do. */
sealed interface TodoNotice {
    /** They're in [project]'s to-dos. */
    data class Saved(val project: String) : TodoNotice

    data object Offline : TodoNotice
}

internal fun ComposerStore.tell(notice: TodoNotice) = update { it.copy(todoNotice = notice) }

internal fun ComposerStore.dismissTodoNotice() = update { it.copy(todoNotice = null) }
