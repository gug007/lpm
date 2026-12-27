package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.ElapsedText
import cx.lpm.mobile.feature.terminal.R

/** How long the agent has waited on an answer; [short] without its word, which is still spoken. */
@Composable
internal fun ConversationAskWait(
    since: Long,
    modifier: Modifier = Modifier,
    short: Boolean = false
) {
    val waiting = stringResource(R.string.conversation_ask_waiting)
    val style = LpmTheme.typography.footnote
    val color = LpmTheme.colors.secondaryLabel
    Row(modifier) {
        Text(
            text = if (short) "· " else waiting,
            modifier = if (short) {
                Modifier.semantics { contentDescription = waiting }
            } else {
                Modifier
            },
            color = color,
            style = style,
            maxLines = 1
        )
        ElapsedText(since = since, until = null, color = color, style = style)
    }
}

/** The amber dot of who waits on an answer: iOS `AskDot`. */
@Composable
internal fun ConversationAskDot(modifier: Modifier = Modifier) {
    val orange = LpmTheme.colors.orange
    Box(
        modifier
            .background(orange.copy(alpha = 0.18f), CircleShape)
            .padding(3.dp)
    ) {
        Box(
            Modifier
                .size(7.dp)
                .background(orange, CircleShape)
        )
    }
}
