package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.projects.R

/** "Done in 12m", or the state's label, in its color until read and gray after. */
@Composable
internal fun ReplyStateChip(reply: AgentReply, now: Long, modifier: Modifier = Modifier) {
    val state = reply.row.state
    val tint = if (reply.unread) state.tint else LpmTheme.colors.secondaryLabel
    val took = if (state == AgentState.Done) reply.row.elapsed(now) else null
    Row(
        modifier
            .height(26.dp)
            .background(tint.copy(alpha = 0.18f), CircleShape)
            .padding(horizontal = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(
                if (state ==
                    AgentState.Error
                ) {
                    DesignR.drawable.ic_warning_fill
                } else {
                    DesignR.drawable.ic_check
                }
            ),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(14.dp)
        )
        Text(
            text = took?.let { stringResource(R.string.reply_done_in, it) } ?: state.label,
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
            color = tint
        )
    }
}
