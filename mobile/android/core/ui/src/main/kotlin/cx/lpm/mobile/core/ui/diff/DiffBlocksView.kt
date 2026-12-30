package cx.lpm.mobile.core.ui.diff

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
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * A whole diff drawn the way Git review draws one: each line's number in a pinned
 * gutter, the code kept to one line and scrolled sideways, syntax colours, and the
 * changed words marked inside changed lines. [marks] paint over a block's code;
 * [onPlaced] hears where each block sits.
 */
@Composable
fun DiffBlocksView(
    parsed: ParsedDiff,
    modifier: Modifier = Modifier,
    marks: (DiffBlock) -> List<AnnotatedString.Range<SpanStyle>> = { emptyList() },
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
                    marks = marks(block)
                )
            }
        }
    }
}
