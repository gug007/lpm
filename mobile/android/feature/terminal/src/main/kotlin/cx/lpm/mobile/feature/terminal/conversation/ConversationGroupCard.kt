package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * Several entries that came together, on one card: a header with [icon], [title] and
 * what [trailing] adds at its end, then a line each of [rows], set apart by hairlines,
 * unless it's folded to its header ([fold]).
 */
@Composable
internal fun <T> ConversationGroupCard(
    icon: Painter,
    title: AnnotatedString,
    rows: List<T>,
    rowKey: (index: Int, row: T) -> Any,
    modifier: Modifier = Modifier,
    fold: CardFold? = null,
    trailing: @Composable RowScope.() -> Unit = {},
    row: @Composable (T) -> Unit
) {
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(LpmTheme.colors.label.copy(alpha = 0.05f))
    ) {
        ConversationCardHeading(icon, title, fold = fold, trailing = trailing)
        if (fold?.open != false) {
            rows.forEachIndexed { index, item ->
                ConversationHairline()
                key(rowKey(index, item)) { row(item) }
            }
        }
    }
}
