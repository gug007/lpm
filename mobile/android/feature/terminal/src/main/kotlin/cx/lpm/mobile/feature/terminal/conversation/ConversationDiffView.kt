package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.diff.DiffBlocksView
import cx.lpm.mobile.core.ui.diff.ParsedDiff

/**
 * A step's diff, drawn as Git review draws one, with what [find] matches marked.
 * [onPlaced] hears where each block sits, for a search to scroll to.
 */
@Composable
internal fun ConversationDiffView(
    parsed: ParsedDiff,
    modifier: Modifier = Modifier,
    find: ConversationFind = ConversationFind(),
    onPlaced: ((block: Int, y: Float) -> Unit)? = null
) {
    val yellow = LpmTheme.colors.yellow
    DiffBlocksView(
        parsed = parsed,
        modifier = modifier,
        marks = { block ->
            if (find.query.isEmpty()) emptyList() else find.marks(block.code, block.id, yellow)
        },
        onPlaced = onPlaced
    )
}
