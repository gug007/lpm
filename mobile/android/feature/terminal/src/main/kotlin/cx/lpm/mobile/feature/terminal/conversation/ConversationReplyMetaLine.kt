package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.ConversationReplyMeta

/**
 * Beside a finished turn's reply actions: the model and level that wrote it, the tokens
 * it took and what they'd cost at API prices, and when it came. [provider]: "claude" or
 * "codex"; [options] the Mac's agents, which name their models and levels.
 */
@Composable
internal fun ConversationReplyMetaLine(
    meta: ConversationReplyMeta,
    provider: String,
    options: List<AgentOption>?,
    modifier: Modifier = Modifier
) {
    val time = rememberClockTime(meta.at)
    val parts = remember(meta, provider, options, time) {
        meta.parts(provider, options) { time.orEmpty() }
    }
    if (parts.isEmpty()) return
    Text(
        text = parts.joinToString(" · "),
        modifier = modifier,
        style = LpmTheme.typography.caption1,
        color = LpmTheme.colors.tertiaryLabel,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
    )
}
