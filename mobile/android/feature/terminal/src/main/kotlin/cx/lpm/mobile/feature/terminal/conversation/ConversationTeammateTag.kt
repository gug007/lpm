package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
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
import cx.lpm.mobile.core.model.ConversationTeammateMessage.State
import cx.lpm.mobile.feature.terminal.R

/**
 * How a teammate's turn went, by its shape as well as its colour: "Finished" with a check
 * in green, "Stopped" with a cross in red, "Idle" in grey. A plain message has no tag.
 */
@Composable
internal fun ConversationTeammateTag(state: State, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val label = when (state) {
        State.Finished -> R.string.conversation_teammate_finished
        State.Failed -> R.string.conversation_teammate_stopped
        State.Idle -> R.string.conversation_teammate_idle
        State.Message -> return
    }
    val icon = when (state) {
        State.Finished -> DesignR.drawable.ic_check
        State.Failed -> DesignR.drawable.ic_close
        else -> null
    }
    val tint = when (state) {
        State.Finished -> colors.green
        State.Failed -> colors.red
        else -> colors.secondaryLabel
    }
    Row(
        modifier
            .background(tint.copy(alpha = tint.alpha * TAG_WASH), CircleShape)
            .padding(horizontal = 6.dp, vertical = 1.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (icon != null) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(12.dp)
            )
        }
        Text(
            text = stringResource(label),
            style = LpmTheme.typography.caption2.copy(fontWeight = FontWeight.Medium),
            color = tint,
            maxLines = 1,
            softWrap = false
        )
    }
}

private const val TAG_WASH = 0.12f
