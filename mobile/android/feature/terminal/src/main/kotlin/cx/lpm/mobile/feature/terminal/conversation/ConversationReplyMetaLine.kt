package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * Beside a finished turn's reply actions: the model and level that wrote it, the tokens
 * it took and what they'd cost at API prices, and when it came, as the reply footer
 * chooses them ("Opus 5.5 · Extra High · 8:05 PM").
 */
@Composable
internal fun ConversationReplyMetaLine(text: String, modifier: Modifier = Modifier) {
    if (text.isEmpty()) return
    Text(
        text = text,
        modifier = modifier,
        style = LpmTheme.typography.caption1,
        color = LpmTheme.colors.tertiaryLabel,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
    )
}
