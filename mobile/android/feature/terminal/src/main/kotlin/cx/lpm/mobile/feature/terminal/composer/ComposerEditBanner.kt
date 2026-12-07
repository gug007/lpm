package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.conversation.rememberClockTime

/**
 * Over the message box while it edits a sent Claude Code prompt (iOS `ComposerEditBanner`):
 * which one, that Send rewinds to before it, and a way out that keeps what's written.
 */
@Composable
internal fun ComposerEditBanner(
    edit: ComposerEdit,
    onCancel: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val time = rememberClockTime(edit.at)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.06f), BannerShape)
            .padding(start = 10.dp, end = 4.dp, top = 2.dp, bottom = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_edit),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(15.dp)
        )
        val title = if (time != null) {
            stringResource(R.string.composer_editing_at, time)
        } else {
            stringResource(R.string.composer_editing)
        }
        val note = stringResource(R.string.composer_editing_note)
        Text(
            text = buildAnnotatedString {
                withStyle(SpanStyle(color = colors.label, fontWeight = FontWeight.Medium)) {
                    append(title)
                }
                append(" · $note")
            },
            modifier = Modifier.weight(1f),
            style = typography.footnote,
            color = colors.secondaryLabel,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        BannerButton(enabled = true, onClick = onCancel) {
            Box(
                Modifier
                    .heightIn(min = 28.dp)
                    .padding(horizontal = 6.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    stringResource(R.string.composer_cancel),
                    style = typography.footnote.copy(fontWeight = FontWeight.Medium),
                    color = colors.secondaryLabel
                )
            }
        }
    }
}
