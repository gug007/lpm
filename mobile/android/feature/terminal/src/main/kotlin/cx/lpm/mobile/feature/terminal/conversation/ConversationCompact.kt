package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.model.ConversationDensity
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationStepLine
import cx.lpm.mobile.core.model.ConversationViewRow

/** How the conversation is laid out (the "…" menu's View › Layout). */
internal val LocalConversationDensity = staticCompositionLocalOf { ConversationDensity.Compact }

/**
 * Inside a run of steps in the compact chat: its lines draw plain, not as a card's. Cards
 * of their own (subagents, teammates) stay as they are.
 */
internal val LocalStepLines = staticCompositionLocalOf { false }

@Composable
@ReadOnlyComposable
internal fun compactChat(): Boolean =
    LocalConversationDensity.current == ConversationDensity.Compact

/** What steps right under the words that called them keep above them in the compact chat. */
private val HUG_GAP = 2.dp

/** What a prompt that starts a new turn keeps above it. */
private val NEXT_TURN_GAP = 28.dp

/** A prompt that starts a new turn, under the last one's end rather than a day or gap line. */
internal fun opensNextTurn(above: ConversationRow?, row: ConversationRow): Boolean =
    row is ConversationRow.Entry && row.item.kind is ConversationItem.Kind.Prompt &&
        above != null && above !is ConversationRow.Day && above !is ConversationRow.Gap &&
        above !is ConversationRow.Fork

/**
 * The room above [row] in a list spaced [ROW_GAP] apart, [above] the row over it (the
 * desktop's spaceAbove).
 */
internal fun rowGapAbove(above: ConversationRow?, row: ConversationRow, compact: Boolean): Dp =
    when {
        row is ConversationRow.Fork && above != null -> NEXT_TURN_GAP
        opensNextTurn(above, row) -> NEXT_TURN_GAP
        compact && ConversationStepLine.hugsWords(above, row) -> HUG_GAP
        else -> ROW_GAP
    }

/** As [rowGapAbove]; none where a step goes on from the one over it. */
internal fun viewRowGapAbove(
    above: ConversationViewRow?,
    row: ConversationViewRow,
    compact: Boolean
): Dp = if (row.joins?.above == true) 0.dp else rowGapAbove(above?.row, row.row, compact)

/**
 * Leaves [gap] above a row in a list spaced [ROW_GAP] apart: more room is padding, and with
 * less the row reaches up into the list's gap and takes that much less room in it.
 */
internal fun Modifier.gapAbove(gap: Dp): Modifier = if (gap > ROW_GAP) {
    padding(top = gap - ROW_GAP)
} else if (gap == ROW_GAP) {
    this
} else {
    layout { measurable, constraints ->
        val pull = (ROW_GAP - gap).roundToPx()
        val placeable = measurable.measure(constraints)
        layout(placeable.width, (placeable.height - pull).coerceAtLeast(0)) {
            placeable.place(0, -pull)
        }
    }
}
