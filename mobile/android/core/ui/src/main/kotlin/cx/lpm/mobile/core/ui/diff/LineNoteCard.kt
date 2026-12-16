package cx.lpm.mobile.core.ui.diff

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * Your note under the line it's on, waiting to be sent (iOS `LineNoteCard`). [code] is the
 * line it's about, for a note that isn't drawn under it.
 */
@Composable
fun LineNoteCard(
    title: String,
    text: String,
    spoken: String,
    hint: String,
    onEdit: () -> Unit,
    modifier: Modifier = Modifier,
    code: String? = null
) {
    val colors = LpmTheme.colors
    val shape = RoundedCornerShape(10.dp)
    Column(
        modifier
            .fillMaxWidth()
            .padding(start = 36.dp, end = 10.dp, top = 4.dp, bottom = 4.dp)
            .background(colors.orange.copy(alpha = 0.1f), shape)
            .border(1.dp, colors.orange.copy(alpha = 0.35f), shape)
            .clickableNoIndication(onClick = onEdit, onClickLabel = hint)
            .clearAndSetSemantics { contentDescription = spoken }
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Text(
            title,
            style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold),
            color = colors.orange
        )
        if (!code.isNullOrEmpty()) {
            Text(
                code,
                style = DiffCodeStyle,
                color = colors.secondaryLabel,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        Text(text, style = LpmTheme.typography.subheadline, color = colors.label)
    }
}
