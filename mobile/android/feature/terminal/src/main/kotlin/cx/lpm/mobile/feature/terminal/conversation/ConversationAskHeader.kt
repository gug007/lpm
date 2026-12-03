package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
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
import cx.lpm.mobile.core.ui.ElapsedText
import cx.lpm.mobile.feature.terminal.R

/**
 * Who is waiting and for how long, in the one amber the card keeps, with the way to
 * the terminal for a question the list can't answer: iOS `ConversationAskHeader`.
 * [asking] says a question was read off the screen; without one, the agent only needs
 * you.
 */
@Composable
internal fun ConversationAskHeader(
    agent: String,
    asking: Boolean,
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
        Box(
            Modifier
                .background(colors.orange.copy(alpha = 0.18f), CircleShape)
                .padding(3.dp)
        ) {
            Box(
                Modifier
                    .size(7.dp)
                    .background(colors.orange, CircleShape)
            )
        }
        val who = if (asking) {
            R.string.conversation_ask_asking
        } else {
            R.string.conversation_ask_needs_you
        }
        Text(
            text = stringResource(who, agent),
            modifier = Modifier.weight(1f, fill = false),
            style = style.copy(fontWeight = FontWeight.SemiBold),
            color = colors.orange,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        if (since != null) {
            Row {
                Text(
                    text = stringResource(R.string.conversation_ask_waiting),
                    color = colors.secondaryLabel,
                    style = style,
                    maxLines = 1
                )
                ElapsedText(
                    since = since,
                    until = null,
                    color = colors.secondaryLabel,
                    style = style
                )
            }
        }
        Box(Modifier.weight(1f))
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
