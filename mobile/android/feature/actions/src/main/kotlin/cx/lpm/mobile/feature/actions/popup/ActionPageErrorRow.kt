package cx.lpm.mobile.feature.actions.popup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ActionPageError
import cx.lpm.mobile.feature.actions.R

/**
 * One error in a mini app's list (iOS `ActionPageErrorRow`): what it says and where, and
 * on a tap its full text and stack, as it would be sent.
 */
@Composable
internal fun ActionPageErrorRow(error: ActionPageError, open: Boolean, onToggle: () -> Unit) {
    val colors = LpmTheme.colors
    val footnote = LpmTheme.typography.footnote
    val hint = stringResource(if (open) R.string.page_errors_back else R.string.page_errors_show)
    ListRow(
        onClick = onToggle,
        modifier = Modifier.semantics { onClick(label = hint, action = null) },
        leading = {
            Icon(
                painter = painterResource(DesignR.drawable.ic_cancel),
                contentDescription = null,
                tint = colors.red,
                modifier = Modifier.size(22.dp)
            )
        },
        trailing = {
            if (error.count > 1) {
                Text("×${error.count}", style = footnote, color = colors.secondaryLabel)
            }
            DisclosureChevron(Modifier.rotate(if (open) 90f else 0f))
        }
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                error.message,
                style = LpmTheme.typography.body,
                color = colors.label,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            if (error.request.isNotEmpty()) {
                Text(
                    error.shortRequest,
                    style = footnote,
                    color = colors.label,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Text(
                listOf(error.kind.label, error.place(short = true))
                    .filter { it.isNotEmpty() }
                    .joinToString(" · "),
                style = footnote,
                color = colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
    if (open) {
        ListRow {
            SelectionContainer(Modifier.fillMaxWidth()) {
                Text(
                    error.details,
                    style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
                    color = colors.secondaryLabel
                )
            }
        }
    }
}
