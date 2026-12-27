package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.rememberClockTime
import cx.lpm.mobile.feature.terminal.R

/**
 * Lines quoted from a reply, as an inset that names the reply and, with [onShow], goes
 * back to it when it's still in the conversation ([source]).
 */
@Composable
internal fun ConversationPromptQuote(
    text: String,
    modifier: Modifier = Modifier,
    source: ConversationQuoteSource? = null,
    onShow: ((String) -> Unit)? = null
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val time = rememberClockTime(source?.at)
    val hint = stringResource(R.string.conversation_quote_shows_reply)
    val show = if (source != null && onShow != null) {
        Modifier.clickableNoIndication({ onShow(source.id) }, onClickLabel = hint)
    } else {
        Modifier
    }
    Column(
        modifier
            .fillMaxWidth()
            .then(show)
            .background(colors.systemBackground.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
            .padding(horizontal = 10.dp, vertical = 6.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_reply),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(13.dp)
            )
            val said = when {
                source == null -> stringResource(R.string.conversation_quote_label)
                time != null -> "${source.agent} · $time"
                else -> source.agent
            }
            Text(said, style = type.caption2, color = colors.secondaryLabel, maxLines = 1)
        }
        Text(
            text = text,
            style = type.subheadline,
            color = colors.secondaryLabel,
            modifier = Modifier.fillMaxWidth()
        )
    }
}
