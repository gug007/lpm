package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.diff.DiffBlock
import cx.lpm.mobile.core.ui.diff.DiffBlockKind
import cx.lpm.mobile.core.ui.diff.DiffCodeBlock
import cx.lpm.mobile.core.ui.diff.DiffCodeStyle
import cx.lpm.mobile.core.ui.diff.HunkSeparator
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.rememberDiffColors

/**
 * A step's diff drawn the way Git review draws one: each line's number in a pinned
 * gutter, the code kept to one line and scrolled sideways, syntax colours, and the
 * changed words marked inside changed lines. [limit] lines show before the fold;
 * [onPlaced] hears where each block sits, for a search to scroll to.
 */
@Composable
internal fun ConversationDiffView(
    parsed: ParsedDiff,
    modifier: Modifier = Modifier,
    limit: Int? = null,
    find: ConversationFind = ConversationFind(),
    onPlaced: ((block: Int, y: Float) -> Unit)? = null
) {
    val colors = LpmTheme.colors
    val diffColors = rememberDiffColors()
    val shown = remember(parsed, limit) { shownBlocks(parsed.blocks, limit) }
    val shape = RoundedCornerShape(8.dp)
    val maxHeight = limit?.let {
        with(LocalDensity.current) { DiffCodeStyle.lineHeight.toDp() } * it + 28.dp
    }
    Column(
        modifier
            .fillMaxWidth()
            .then(if (maxHeight != null) Modifier.heightIn(max = maxHeight) else Modifier)
            .clipToBounds()
            .clip(shape)
            .background(colors.systemBackground)
            .border(1.dp, colors.label.copy(alpha = 0.08f), shape)
    ) {
        shown.forEach { block ->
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

/** Whole blocks up to the fold, so a long diff isn't laid out only to be cut off. */
private fun shownBlocks(blocks: List<DiffBlock>, limit: Int?): List<DiffBlock> {
    if (limit == null) return blocks
    val result = mutableListOf<DiffBlock>()
    var lines = 0
    for (block in blocks) {
        if (block.kind == DiffBlockKind.Code) {
            if (lines >= limit) break
            lines += block.lineCount
        }
        result += block
    }
    return result
}
