package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.diff.DiffBlockKind
import cx.lpm.mobile.core.ui.diff.DiffCodeBlock
import cx.lpm.mobile.core.ui.diff.HunkSeparator
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.rememberDiffColors

/**
 * A step's diff drawn the way Git review draws one: each line's number in a pinned
 * gutter, the code kept to one line and scrolled sideways, syntax colours, and the
 * changed words marked inside changed lines. [onPlaced] hears where each block sits, for a
 * search to scroll to.
 */
@Composable
internal fun ConversationDiffView(
    parsed: ParsedDiff,
    modifier: Modifier = Modifier,
    find: ConversationFind = ConversationFind(),
    onPlaced: ((block: Int, y: Float) -> Unit)? = null
) {
    val colors = LpmTheme.colors
    val diffColors = rememberDiffColors()
    val shape = RoundedCornerShape(8.dp)
    Column(
        modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.systemBackground)
            .border(1.dp, colors.label.copy(alpha = 0.08f), shape)
    ) {
        parsed.blocks.forEach { block ->
            val placed = onPlaced?.let { report ->
                Modifier.onPlaced { report(block.id, it.positionInParent().y) }
            } ?: Modifier
            if (block.kind == DiffBlockKind.Hunk) {
                HunkSeparator(block, placed)
            } else {
                DiffCodeBlock(
                    block = block,
                    colors = diffColors,
                    modifier = placed,
                    marks = if (find.query.isEmpty()) {
                        emptyList()
                    } else {
                        find.marks(block.code, block.id, colors.yellow)
                    }
                )
            }
        }
    }
}
