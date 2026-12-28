package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.ElapsedText
import cx.lpm.mobile.feature.terminal.R

/**
 * At the end of a question card's first line: which of several it is ([place], "1 of 3"),
 * how long the agent has waited, and the way to the terminal for a question the card can't
 * answer (iOS `ConversationAskEnd`, the desktop's).
 */
@Composable
internal fun ConversationAskEnd(
    place: String?,
    since: Long?,
    onShowTerminal: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    Row(
        modifier.height(22.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (place != null) {
            Text(
                text = place,
                modifier = Modifier
                    .background(colors.orange.copy(alpha = 0.16f), CircleShape)
                    .padding(horizontal = 7.dp, vertical = 2.dp),
                style = typography.caption1.copy(
                    fontWeight = FontWeight.SemiBold,
                    fontFeatureSettings = "tnum"
                ),
                color = colors.orange,
                maxLines = 1
            )
        }
        ConversationAskDot()
        if (since != null) {
            val waiting = stringResource(R.string.conversation_ask_wait)
            Box(Modifier.semantics { contentDescription = waiting }) {
                ElapsedText(
                    since = since,
                    until = null,
                    color = colors.secondaryLabel,
                    style = typography.footnote
                )
            }
        }
        Box(
            Modifier
                .size(width = 28.dp, height = 22.dp)
                .clickable(role = Role.Button, onClick = onShowTerminal),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_terminal),
                contentDescription = stringResource(R.string.conversation_ask_answer_terminal),
                tint = colors.secondaryLabel,
                modifier = Modifier.size(18.dp)
            )
        }
    }
}
