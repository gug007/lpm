package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationViewRow

/**
 * A row in the chat's list, [gap] under the one [above] it, and in a turn's work beside the
 * line down from its own. [startsNew]: what came in since the reader last looked starts here.
 */
@Composable
internal fun ConversationPlacedRow(
    row: ConversationViewRow,
    above: ConversationViewRow?,
    gap: Dp,
    modifier: Modifier = Modifier,
    startsNew: Boolean = false,
    content: @Composable () -> Unit
) {
    // The line starts under its turn's, or under the "New" divider, and runs on from one
    // row to the next.
    val goesOn = row.inWork && above?.inWork == true && !startsNew
    Column(
        modifier.gapAbove(if (goesOn) 0.dp else gap),
        verticalArrangement = Arrangement.spacedBy(ROW_GAP)
    ) {
        if (startsNew) ConversationNewDivider()
        Box(
            (if (row.inWork) Modifier.workRail() else Modifier)
                .padding(top = if (goesOn) gap else 0.dp)
        ) { content() }
    }
}

/** What a finished turn's work holds, beside the line down from its own. */
@Composable
@ReadOnlyComposable
internal fun Modifier.workRail(): Modifier {
    val rule = LpmTheme.colors.label.copy(alpha = 0.09f)
    return padding(start = 6.dp)
        .drawBehind { drawRect(rule, size = Size(1.dp.toPx(), size.height)) }
        .padding(start = 12.dp)
}
