package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.terminal.R

/**
 * The agent can't get its answer and tries again by itself (iOS
 * `ConversationRetryingLine`): when it next does, how many tries it has left before the
 * turn stops, and why, as the desktop's Working line says it (ConversationRetrying.tsx).
 */
@Composable
internal fun ConversationRetryingLine(
    provider: String,
    retry: ConversationHeld.Retry,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.subheadline
    Column(
        modifier.semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            ConversationWorkingMark(provider, breathing = true)
            Text(
                text = stringResource(R.string.conversation_retrying),
                style = style.copy(fontWeight = FontWeight.SemiBold),
                color = colors.orange,
                maxLines = 1
            )
            Text(
                text = stringResource(
                    R.string.conversation_retrying_attempt,
                    ConversationHeld.countdown(retry.next, tickingNow()),
                    retry.attempt,
                    retry.of
                ),
                style = style.copy(fontFeatureSettings = "tnum"),
                color = colors.secondaryLabel
            )
        }
        if (retry.reason.isNotEmpty()) {
            Text(
                text = retry.reason,
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
