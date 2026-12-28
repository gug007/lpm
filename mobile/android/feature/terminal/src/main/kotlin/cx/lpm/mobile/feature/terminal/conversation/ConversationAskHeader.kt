package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * An agent that needs you for what can't be read off its screen: who, for how long, and the
 * way to the terminal to answer (iOS `ConversationAskHeader`). A question that can be read
 * is its card's own first line instead ([ConversationAskEnd]).
 */
@Composable
internal fun ConversationAskHeader(
    agent: String,
    since: Long?,
    onShowTerminal: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    Row(
        modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ConversationAskDot()
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = stringResource(R.string.conversation_ask_needs_you, agent),
                modifier = Modifier.weight(1f, fill = false),
                style = style.copy(fontWeight = FontWeight.SemiBold),
                color = colors.orange,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (since != null) ConversationAskWait(since)
        }
        LinkButton(
            text = stringResource(R.string.conversation_ask_terminal),
            onClick = onShowTerminal,
            icon = painterResource(DesignR.drawable.ic_terminal),
            iconSize = 16.dp,
            color = colors.secondaryLabel,
            textStyle = style.copy(fontWeight = FontWeight.Medium)
        )
    }
}
