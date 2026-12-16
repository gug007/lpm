package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationViewMode
import cx.lpm.mobile.core.model.ConversationViewRow
import cx.lpm.mobile.core.model.ConversationViewRows
import cx.lpm.mobile.core.model.PlacedPin
import cx.lpm.mobile.core.model.holder
import cx.lpm.mobile.core.model.isSaid
import cx.lpm.mobile.core.model.oldestAt
import cx.lpm.mobile.core.model.pinnable
import cx.lpm.mobile.core.model.rowAt

/**
 * What the reader's view of the chat draws of it: the rows [drawn], and the [state] with
 * those rows in place of [all] of them. [pinnable] are the rows its pins are placed in.
 */
@Immutable
internal class ConversationViewed(
    val state: ConversationUiState,
    val drawn: List<ConversationViewRow>,
    val all: List<ConversationRow>,
    val pinnable: List<ConversationRow>,
    private val mode: ConversationViewMode
) {
    /** The row entry [id] is in; null where this view leaves it out. */
    fun rowOf(id: String): String? = drawn.holder(id)?.id

    /** How many entries this view shows came in since the reader left the end, at [leftAt]. */
    fun unseen(leftAt: String?): Int {
        val items = state.items
        val at = leftAt?.let { id -> items.indexOfLast { it.id == id } } ?: return 0
        if (at < 0) return 0
        val since = items.subList(at + 1, items.size)
        return if (mode == ConversationViewMode.Focus) since.count { it.isSaid } else since.size
    }

    /** The newest entry this view shows, in a few words. */
    val newest: String?
        get() = state.items
            .lastOrNull { mode != ConversationViewMode.Focus || it.isSaid }?.preview()
}

/** [rows] as the reader's view of the chat draws them, with what they opened or shut. */
@Composable
internal fun rememberViewRows(rows: List<ConversationRow>): List<ConversationViewRow> {
    val mode = LocalConversationView.current
    val folds = LocalOpenedRows.current
    val made = remember { ConversationViewRows { thoughtGist(it.thinking) } }
    val opened = folds?.keys?.takeIf { mode == ConversationViewMode.Focus }.orEmpty()
    val shut = folds?.shut?.takeIf { mode == ConversationViewMode.Detailed }.orEmpty()
    return remember(rows, mode, opened, shut) { made.of(rows, mode, opened, shut) }
}

@Composable
internal fun rememberViewed(state: ConversationUiState): ConversationViewed {
    val mode = LocalConversationView.current
    val drawn = rememberViewRows(state.rows)
    return remember(state, drawn, mode) {
        if (mode == ConversationViewMode.Normal) {
            return@remember ConversationViewed(state, drawn, state.rows, state.rows, mode)
        }
        val pinnable = drawn.pinnable(state.rows, mode)
        val viewed = state.copy(
            rows = drawn.map { it.row },
            newRow = state.newEntry?.let { drawn.rowAt(it, state.rows) },
            // The focus view leaves out the to-do list too.
            plan = state.plan.takeIf { mode != ConversationViewMode.Focus },
            placed = PlacedPin.place(
                state.pins.orEmpty(),
                pinnable,
                state.more,
                state.items.oldestAt
            )
        )
        ConversationViewed(viewed, drawn, state.rows, pinnable, mode)
    }
}
