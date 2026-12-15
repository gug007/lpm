package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationViewRow
import cx.lpm.mobile.core.model.standIn
import kotlin.math.roundToInt

/** What the chat last drew, and in which view. */
private class LastDrawn(var mode: Any, var rows: List<ConversationViewRow>)

/**
 * Keeps the reader where they were when another view of the chat is picked: at its end, or
 * with the row at the top of the screen where it was. Where that row has gone, the one its
 * first entry is in now comes to [room] under the top. [list] is laid out from the end up,
 * [indexOf] a row's place in it and [all] the chat's rows.
 */
@Composable
internal fun HoldPlaceInViews(
    list: LazyListState,
    drawn: List<ConversationViewRow>,
    all: List<ConversationRow>,
    room: Dp,
    atEnd: () -> Boolean,
    indexOf: (row: String) -> Int?,
    onHold: () -> Unit = {}
) {
    val mode = LocalConversationView.current.mode
    val density = LocalDensity.current
    val was = remember { LastDrawn(mode, drawn) }
    // Before the list is laid out, so no frame shows it anywhere else.
    SideEffect {
        val before = was.rows
        val changed = was.mode != mode
        was.mode = mode
        was.rows = drawn
        if (!changed) return@SideEffect
        if (atEnd()) {
            list.requestScrollToItem(0)
        } else {
            val (roomPx, gapPx) = with(density) { room.toPx() to ROW_GAP.toPx() }
            list.hold(before, drawn, all, roomPx, gapPx, indexOf)
            onHold()
        }
    }
}

private fun LazyListState.hold(
    before: List<ConversationViewRow>,
    drawn: List<ConversationViewRow>,
    all: List<ConversationRow>,
    room: Float,
    gap: Float,
    indexOf: (row: String) -> Int?
) {
    val info = layoutInfo
    val end = info.viewportEndOffset
    val top = info.visibleItemsInfo.lastOrNull { it.offset < end - room } ?: return
    val read = PinnedPrompt.readRow(before.map { it.row }, top.key as? String) ?: return
    val stand = drawn.standIn(read, before, all) ?: return
    val at = indexOf(stand) ?: return
    val y = if (stand == top.key) (end - top.offset - top.size).toFloat() else room
    // The row's height isn't known until it's laid out, but the one above it ends a gap
    // over its top. The first row of all has none, and goes to the top.
    if (drawn.firstOrNull()?.id == stand) {
        requestScrollToItem(at, info.viewportSize.height)
    } else {
        requestScrollToItem(at + 1, -(end - y + gap).roundToInt())
    }
}
