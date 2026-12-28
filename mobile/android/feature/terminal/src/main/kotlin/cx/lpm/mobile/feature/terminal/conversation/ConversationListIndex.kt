package cx.lpm.mobile.feature.terminal.conversation

import cx.lpm.mobile.core.model.ConversationNotices

internal const val PLAN_KEY = "plan"

/** The agent the status is of, which only has one while it works. */
internal fun atWork(state: ConversationUiState) = state.agent?.takeIf {
    state.working && !ConversationNotices.died(state.items, codex = it.provider == "Codex")
}

/** The key of what's sending as [id]. */
internal fun sendingKey(id: String) = "sending:$id"

/** The list index of the newest sending: after the end, the status and what awaits an answer. */
private fun firstSendingIndex(state: ConversationUiState): Int =
    1 + (if (atWork(state) != null) 1 else 0) + (if (state.awaitingShown) 1 else 0)

/** The list index of the newest row: after what's sending, Mark as Read on its own and the plan. */
private fun firstRowIndex(state: ConversationUiState): Int =
    firstSendingIndex(state) + state.sending.size +
        (if (state.marksReadAlone) 1 else 0) + (if (state.plan != null) 1 else 0)

/** The list index of row [id], the list running newest first; null while it isn't loaded. */
internal fun listIndexOf(state: ConversationUiState, id: String): Int? =
    state.rows.indexOfFirst { it.id == id }.takeIf { it >= 0 }
        ?.let { at -> firstRowIndex(state) + state.rows.lastIndex - at }

/** The list index of what's drawn as [key] and can open; null while it isn't there. */
internal fun ConversationViewed.indexOfKey(key: Any): Int? {
    if (key == PLAN_KEY) return firstRowIndex(state).dec().takeIf { state.plan != null }
    val row = drawn.indexOfFirst { it.id == key }
    if (row >= 0) return firstRowIndex(state) + drawn.lastIndex - row
    val sending = state.sending.indexOfFirst { sendingKey(it.id) == key }
    return if (sending >= 0) firstSendingIndex(state) + state.sending.lastIndex - sending else null
}
