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
 * Who is waiting and for how long, in the one amber the card keeps, with the way to
 * the terminal for a question the card can't answer: iOS `ConversationAskHeader`.
 * [asking] says a question was read off the screen; without one, the agent only needs you.
 * [place]: which of several it asks, "1 of 3".
 */
@Composable
internal fun ConversationAskHeader(
    agent: String,
    asking: Boolean,
    since: Long?,
    onShowTerminal: () -> Unit,
    modifier: Modifier = Modifier,
    place: String? = null
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    Row(
        modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ConversationAskDot()
        val who = if (asking) {
            R.string.conversation_ask_asking
        } else {
            R.string.conversation_ask_needs_you
        }
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = stringResource(who, agent),
                modifier = Modifier.weight(1f, fill = false),
                style = style.copy(fontWeight = FontWeight.SemiBold),
                color = colors.orange,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (place != null) {
                Text(text = "· $place", style = style, color = colors.secondaryLabel, maxLines = 1)
            }
            if (since != null) ConversationAskWait(since, short = place != null)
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
