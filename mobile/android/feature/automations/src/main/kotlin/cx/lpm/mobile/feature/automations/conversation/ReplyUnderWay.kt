package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R

/**
 * A message the agent is still answering, at the end of its conversation: how long it has
 * been at it, and what it has said so far.
 */
@Composable
fun ReplyUnderWay(
    message: String,
    state: AutomationConversationUiState,
    modifier: Modifier = Modifier
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (message.isNotEmpty()) QuestionBubble(message)
        if (state.here.run == null) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                ActivityIndicator(size = ActivityIndicatorSize.Small)
                Text(
                    text = stringResource(
                        if (state.live.isEmpty()) {
                            R.string.chat_waiting_reply
                        } else {
                            R.string.chat_replying
                        }
                    ),
                    style = LpmTheme.typography.caption1,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        } else {
            RunLine(state.here)
        }
        if (state.live.isNotEmpty()) LiveMessage(state.live)
    }
}
