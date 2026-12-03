package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * Several entries that came together, on one card: a header with [icon], [title] and
 * what [trailing] adds at its end, then a line each of [rows], set apart by hairlines.
 */
@Composable
internal fun <T> ConversationGroupCard(
    icon: Painter,
    title: AnnotatedString,
    rows: List<T>,
    rowKey: (index: Int, row: T) -> Any,
    modifier: Modifier = Modifier,
    trailing: @Composable RowScope.() -> Unit = {},
    row: @Composable (T) -> Unit
) {
    val colors = LpmTheme.colors
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(colors.label.copy(alpha = 0.05f))
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 36.dp)
                .padding(horizontal = 12.dp)
                .semantics(mergeDescendants = true) {},
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = icon,
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = title,
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.subheadline,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            trailing()
        }
        rows.forEachIndexed { index, item ->
            ConversationHairline()
            key(rowKey(index, item)) { row(item) }
        }
    }
}
