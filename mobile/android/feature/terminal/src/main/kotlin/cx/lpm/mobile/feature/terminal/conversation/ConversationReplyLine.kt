package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp

/**
 * A reply's line (iOS `ConversationReplyLine`): its [actions], [meta], what its turn took,
 * beside them where the row has room and else under them, and [mark], the session's Mark as
 * Read, at the far end of the actions' row.
 */
@Composable
internal fun ConversationReplyLine(
    modifier: Modifier = Modifier,
    meta: @Composable () -> Unit = {},
    mark: (@Composable () -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit
) {
    Layout(
        contents = listOf<@Composable () -> Unit>(
            { Row(verticalAlignment = Alignment.CenterVertically, content = actions) },
            { Box { meta() } },
            { mark?.invoke() }
        ),
        modifier = modifier
    ) { (actionsSlot, metaSlot, markSlot), constraints ->
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val gap = Gap.roundToPx()
        val first = actionsSlot.first().measure(loose)
        val end = markSlot.firstOrNull()?.measure(loose)
        val metaWidth = metaSlot.first().maxIntrinsicWidth(Constraints.Infinity)
        val beside = if (metaWidth > 0) gap + metaWidth else 0
        val endWidth = end?.let { gap + it.width } ?: 0
        val details = metaSlot.first().measure(loose)

        val oneLine = first.width + beside + endWidth <= constraints.maxWidth
        val markBeside = first.width + endWidth <= constraints.maxWidth
        val width = if (end != null && constraints.hasBoundedWidth) {
            constraints.maxWidth
        } else if (oneLine) {
            first.width + beside + endWidth
        } else {
            maxOf(first.width, details.width, end?.width ?: 0)
        }
        val top = maxOf(
            first.height,
            if (oneLine) details.height else 0,
            if (markBeside) end?.height ?: 0 else 0
        )
        val markTop = if (markBeside) 0 else top
        val metaTop = if (markBeside) top else top + (end?.height ?: 0)
        val height = if (oneLine) top else metaTop + details.height
        layout(width, height) {
            first.placeRelative(0, (top - first.height) / 2)
            if (oneLine) {
                details.placeRelative(first.width + gap, (top - details.height) / 2)
            } else {
                details.placeRelative(0, metaTop)
            }
            end?.placeRelative(
                width - end.width,
                if (markBeside) (top - end.height) / 2 else markTop
            )
        }
    }
}

private val Gap = 4.dp
