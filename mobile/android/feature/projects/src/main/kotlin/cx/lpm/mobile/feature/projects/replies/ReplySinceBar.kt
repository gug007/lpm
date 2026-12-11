package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.ReplyShown.Since
import cx.lpm.mobile.feature.projects.R

/**
 * Over a reply its agent has gone on from (iOS `ReplySinceBar`): what the agent is at now,
 * or its next reply, which shows once the reader asks for it.
 */
@Composable
internal fun ReplySinceBar(
    agent: String,
    since: Since,
    onShow: (AgentReply) -> Unit,
    modifier: Modifier = Modifier
) {
    val said = when (since) {
        Since.Nothing -> return
        Since.Working -> R.string.reply_since_working
        Since.Asked -> R.string.reply_since_asked
        is Since.Newer -> R.string.reply_since_newer
    }
    Row(
        modifier
            .fillMaxWidth()
            .background(LpmTheme.colors.secondarySystemGroupedBackground)
            .padding(horizontal = 20.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = stringResource(said, agent),
            style = LpmTheme.typography.footnote,
            color = LpmTheme.colors.secondaryLabel,
            modifier = Modifier.weight(1f)
        )
        if (since is Since.Newer) {
            CapsuleButton(
                text = stringResource(R.string.reply_since_show),
                onClick = { onShow(since.reply) }
            )
        }
    }
}
